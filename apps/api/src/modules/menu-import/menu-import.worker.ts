import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import {
  MediaPurpose,
  MenuImportFileStatus,
  MenuImportImageStatus,
  MenuImportJobKind,
  MenuImportJobStatus,
  MenuImportStatus,
  Prisma,
} from '@restaurant-saas/prisma';
import sharp from 'sharp';

import { loadEnv } from '../../config/env';
import { PrismaService } from '../../prisma/prisma.service';
import { MediaStorageService } from '../media/media-storage.service';
import { MenuImportService } from './menu-import.service';
import { PdfRasterizerService } from './pdf-rasterizer.service';
import {
  MENU_VISION_PROVIDER,
  type MenuVisionProvider,
} from './providers/menu-vision.provider';

/**
 * Polls pending menu-import jobs and processes them asynchronously.
 */
@Injectable()
export class MenuImportWorkerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(MenuImportWorkerService.name);
  private readonly env = loadEnv();
  private readonly workerId = `worker-${process.pid}`;
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly imports: MenuImportService,
    private readonly mediaStorage: MediaStorageService,
    private readonly pdf: PdfRasterizerService,
    @Inject(MENU_VISION_PROVIDER) private readonly vision: MenuVisionProvider,
  ) {}

  onModuleInit(): void {
    if (!this.env.MENU_IMPORT_ENABLED) {
      return;
    }
    // Skip background polling in vitest unless explicitly enabled.
    if (this.env.NODE_ENV === 'test' && process.env.MENU_IMPORT_WORKER_IN_TEST !== '1') {
      return;
    }
    this.timer = setInterval(() => {
      void this.tick();
    }, this.env.MENU_IMPORT_WORKER_POLL_MS);
  }

  onModuleDestroy(): void {
    if (this.timer) {
      clearInterval(this.timer);
    }
  }

  /**
   * Processes one batch of jobs (also used by tests).
   */
  async tick(): Promise<void> {
    if (this.running) {
      return;
    }
    this.running = true;
    try {
      for (let i = 0; i < this.env.MENU_IMPORT_MAX_CONCURRENT_JOBS; i += 1) {
        const job = await this.claimNextJob();
        if (!job) {
          break;
        }
        await this.processJob(job.id);
      }
    } catch (error) {
      this.logger.error('Menu import worker tick failed', error as Error);
    } finally {
      this.running = false;
    }
  }

  private async claimNextJob() {
    const next = await this.prisma.menuImportJob.findFirst({
      where: { status: MenuImportJobStatus.PENDING },
      orderBy: { createdAt: 'asc' },
    });
    if (!next) {
      return null;
    }

    const claimed = await this.prisma.menuImportJob.updateMany({
      where: { id: next.id, status: MenuImportJobStatus.PENDING },
      data: {
        status: MenuImportJobStatus.RUNNING,
        lockedAt: new Date(),
        lockedBy: this.workerId,
        attempts: { increment: 1 },
      },
    });
    if (claimed.count === 0) {
      return null;
    }
    return next;
  }

  private async processJob(jobId: string): Promise<void> {
    const job = await this.prisma.menuImportJob.findUnique({
      where: { id: jobId },
      include: {
        sourceFile: { include: { mediaAsset: true } },
        page: true,
        import: true,
      },
    });
    if (!job) {
      return;
    }

    try {
      await this.prisma.menuImport.update({
        where: { id: job.importId },
        data: { status: MenuImportStatus.PROCESSING },
      });

      if (job.kind === MenuImportJobKind.PARSE_FILE) {
        await this.handleParseFile(job);
      } else if (job.kind === MenuImportJobKind.EXTRACT_PAGE) {
        await this.handleExtractPage(job);
      } else if (job.kind === MenuImportJobKind.DETECT_IMAGES) {
        await this.handleDetectImages(job);
      } else if (job.kind === MenuImportJobKind.DEDUPE_FINALIZE) {
        await this.handleDedupeFinalize(job);
      }

      await this.prisma.menuImportJob.update({
        where: { id: job.id },
        data: {
          status: MenuImportJobStatus.SUCCEEDED,
          lockedAt: null,
          lockedBy: null,
          lastError: null,
        },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      this.logger.warn(`Job ${job.id} failed: ${message}`);
      const failed = job.attempts >= job.maxAttempts;
      await this.prisma.menuImportJob.update({
        where: { id: job.id },
        data: {
          status: failed ? MenuImportJobStatus.FAILED : MenuImportJobStatus.PENDING,
          lockedAt: null,
          lockedBy: null,
          lastError: message.slice(0, 2000),
        },
      });
      if (job.sourceFileId) {
        await this.prisma.menuImportSourceFile.update({
          where: { id: job.sourceFileId },
          data: {
            status: failed ? MenuImportFileStatus.FAILED : MenuImportFileStatus.QUEUED,
            errorCode: 'JOB_FAILED',
            errorMessage: message.slice(0, 1000),
          },
        });
      }
      if (job.pageId) {
        await this.prisma.menuImportPage.update({
          where: { id: job.pageId },
          data: {
            status: failed ? MenuImportFileStatus.FAILED : MenuImportFileStatus.QUEUED,
            errorCode: 'JOB_FAILED',
            errorMessage: message.slice(0, 1000),
          },
        });
      }
    } finally {
      await this.imports.refreshProgress(job.importId);
      await this.ensureFinalizeQueued(job.importId, job.restaurantId);
    }
  }

  private async handleParseFile(job: {
    id: string;
    importId: string;
    restaurantId: string;
    sourceFileId: string | null;
    sourceFile: {
      id: string;
      mimeType: string;
      mediaAsset: { objectKey: string };
    } | null;
    import: { options: unknown };
  }): Promise<void> {
    if (!job.sourceFile) {
      throw new Error('PARSE_FILE job missing source file');
    }
    const bytes = await this.mediaStorage.readObjectBytes(job.sourceFile.mediaAsset.objectKey);
    const options = (job.import.options ?? {}) as { translateMissing?: boolean };

    await this.prisma.menuImportSourceFile.update({
      where: { id: job.sourceFile.id },
      data: { status: MenuImportFileStatus.PROCESSING },
    });

    let pages: Array<{ pageIndex: number; mimeType: string; bytes: Buffer; rawText: string }>;
    if (job.sourceFile.mimeType === 'application/pdf') {
      pages = await this.pdf.rasterize(bytes);
    } else {
      pages = [
        {
          pageIndex: 0,
          mimeType: job.sourceFile.mimeType,
          bytes,
          rawText: '',
        },
      ];
    }

    await this.imports.assertDailyQuota(job.restaurantId, pages.length);

    await this.prisma.menuImportSourceFile.update({
      where: { id: job.sourceFile.id },
      data: { pageCount: pages.length },
    });

    for (const page of pages) {
      const pageRow = await this.prisma.menuImportPage.upsert({
        where: {
          sourceFileId_pageIndex: {
            sourceFileId: job.sourceFile.id,
            pageIndex: page.pageIndex,
          },
        },
        create: {
          importId: job.importId,
          sourceFileId: job.sourceFile.id,
          restaurantId: job.restaurantId,
          pageIndex: page.pageIndex,
          status: MenuImportFileStatus.QUEUED,
          rawText: page.rawText || null,
        },
        update: {
          status: MenuImportFileStatus.QUEUED,
          rawText: page.rawText || null,
          errorCode: null,
          errorMessage: null,
        },
      });

      // Stash raster bytes as a temporary crop-purpose object for EXTRACT_PAGE.
      const stored = await this.mediaStorage.putObjectBytes({
        restaurantId: job.restaurantId,
        purpose: MediaPurpose.MENU_IMPORT_CROP,
        mimeType: page.mimeType,
        body: page.bytes,
        fileName: `page-${page.pageIndex}.png`,
      });

      await this.prisma.menuImportJob.upsert({
        where: {
          importId_idempotencyKey: {
            importId: job.importId,
            idempotencyKey: `extract-page:${pageRow.id}`,
          },
        },
        create: {
          importId: job.importId,
          restaurantId: job.restaurantId,
          sourceFileId: job.sourceFile.id,
          pageId: pageRow.id,
          kind: MenuImportJobKind.EXTRACT_PAGE,
          status: MenuImportJobStatus.PENDING,
          idempotencyKey: `extract-page:${pageRow.id}`,
          result: {
            objectKey: stored.objectKey,
            mimeType: page.mimeType,
            translateMissing: options.translateMissing !== false,
          },
        },
        update: {
          status: MenuImportJobStatus.PENDING,
          result: {
            objectKey: stored.objectKey,
            mimeType: page.mimeType,
            translateMissing: options.translateMissing !== false,
          },
          lastError: null,
        },
      });
    }

    await this.prisma.menuImportSourceFile.update({
      where: { id: job.sourceFile.id },
      data: { status: MenuImportFileStatus.COMPLETED, errorCode: null, errorMessage: null },
    });
    await this.imports.incrementUsage(job.restaurantId, {
      filesProcessed: 1,
      pagesProcessed: pages.length,
    });
  }

  private async handleExtractPage(job: {
    id: string;
    importId: string;
    restaurantId: string;
    sourceFileId: string | null;
    pageId: string | null;
    result: unknown;
    page: { id: string; pageIndex: number; rawText: string | null } | null;
  }): Promise<void> {
    if (!job.pageId || !job.page || !job.sourceFileId) {
      throw new Error('EXTRACT_PAGE job missing page');
    }
    const meta = (job.result ?? {}) as {
      objectKey?: string;
      mimeType?: string;
      translateMissing?: boolean;
    };
    if (!meta.objectKey || !meta.mimeType) {
      throw new Error('EXTRACT_PAGE job missing raster metadata');
    }

    await this.prisma.menuImportPage.update({
      where: { id: job.pageId },
      data: { status: MenuImportFileStatus.PROCESSING },
    });

    const imageBytes = await this.mediaStorage.readObjectBytes(meta.objectKey);
    const extraction = await this.vision.extractMenuPage({
      restaurantId: job.restaurantId,
      mimeType: meta.mimeType,
      imageBytes,
      pageIndex: job.page.pageIndex,
      rawTextHint: job.page.rawText,
      translateMissing: meta.translateMissing !== false,
    });

    await this.imports.incrementUsage(job.restaurantId, { aiCalls: 1 });
    await this.imports.upsertExtraction({
      importId: job.importId,
      restaurantId: job.restaurantId,
      sourceFileId: job.sourceFileId,
      pageIndex: job.page.pageIndex,
      products: extraction.products,
    });

    await this.prisma.menuImportJob.upsert({
      where: {
        importId_idempotencyKey: {
          importId: job.importId,
          idempotencyKey: `detect-images:${job.pageId}`,
        },
      },
        create: {
          importId: job.importId,
          restaurantId: job.restaurantId,
          sourceFileId: job.sourceFileId,
          pageId: job.pageId,
          kind: MenuImportJobKind.DETECT_IMAGES,
          status: MenuImportJobStatus.PENDING,
          idempotencyKey: `detect-images:${job.pageId}`,
          result: {
            objectKey: meta.objectKey,
            mimeType: meta.mimeType,
            products: extraction.products,
          } as Prisma.InputJsonValue,
        },
        update: {
          status: MenuImportJobStatus.PENDING,
          result: {
            objectKey: meta.objectKey,
            mimeType: meta.mimeType,
            products: extraction.products,
          } as Prisma.InputJsonValue,
        },
      });

    await this.prisma.menuImportPage.update({
      where: { id: job.pageId },
      data: { status: MenuImportFileStatus.COMPLETED, errorCode: null, errorMessage: null },
    });
  }

  private async handleDetectImages(job: {
    importId: string;
    restaurantId: string;
    pageId: string | null;
    result: unknown;
    page: { pageIndex: number } | null;
  }): Promise<void> {
    const meta = (job.result ?? {}) as {
      objectKey?: string;
      mimeType?: string;
      products?: Array<{
        name: { ar: string | null; en: string | null };
        priceMinor: number | null;
        sizeLabel?: string | null;
        imageRegion?: {
          x: number;
          y: number;
          width: number;
          height: number;
          kind: string;
          confidence: number;
        } | null;
      }>;
    };
    if (!meta.objectKey || !meta.products?.length) {
      return;
    }

    const importOptions = await this.prisma.menuImport.findUnique({
      where: { id: job.importId },
      select: { options: true },
    });
    const detect =
      (importOptions?.options as { detectProductImages?: boolean } | null)?.detectProductImages !==
      false;
    if (!detect) {
      return;
    }

    const pageBytes = await this.mediaStorage.readObjectBytes(meta.objectKey);
    const image = sharp(pageBytes);
    const { width, height } = await image.metadata();
    if (!width || !height) {
      return;
    }

    for (const product of meta.products) {
      const region = product.imageRegion;
      if (!region) {
        continue;
      }
      if (region.kind !== 'product_photo') {
        continue;
      }
      if (region.confidence < this.env.MENU_IMPORT_IMAGE_CONFIDENCE_MIN) {
        continue;
      }

      const left = Math.max(0, Math.floor(region.x * width));
      const top = Math.max(0, Math.floor(region.y * height));
      const cropWidth = Math.min(width - left, Math.floor(region.width * width));
      const cropHeight = Math.min(height - top, Math.floor(region.height * height));
      if (cropWidth < 16 || cropHeight < 16) {
        continue;
      }

      const cropped = await sharp(pageBytes)
        .extract({ left, top, width: cropWidth, height: cropHeight })
        .png()
        .toBuffer();

      const stored = await this.mediaStorage.putObjectBytes({
        restaurantId: job.restaurantId,
        purpose: MediaPurpose.MENU_IMPORT_CROP,
        mimeType: 'image/png',
        body: cropped,
        fileName: 'product-crop.png',
      });

      const media = await this.prisma.mediaAsset.create({
        data: {
          restaurantId: job.restaurantId,
          objectKey: stored.objectKey,
          publicUrl: stored.publicUrl,
          mimeType: 'image/png',
          byteSize: stored.byteSize,
          purpose: MediaPurpose.MENU_IMPORT_CROP,
          createdById: (
            await this.prisma.menuImport.findUniqueOrThrow({
              where: { id: job.importId },
              select: { createdById: true },
            })
          ).createdById,
        },
      });

      const fingerprintNameAr = product.name.ar;
      const fingerprintNameEn = product.name.en;
      const { buildProductFingerprint } = await import('./menu-import.fingerprint');
      const fingerprint = buildProductFingerprint({
        nameAr: fingerprintNameAr,
        nameEn: fingerprintNameEn,
        priceMinor: product.priceMinor,
        sizeLabel: product.sizeLabel,
      });

      await this.prisma.menuImportDraftProduct.updateMany({
        where: {
          importId: job.importId,
          restaurantId: job.restaurantId,
          fingerprint,
        },
        data: {
          croppedImageAssetId: media.id,
          imageAssociationConfidence: region.confidence,
          imageStatus: MenuImportImageStatus.CANDIDATE,
        },
      });

      await this.imports.incrementUsage(job.restaurantId, { imagesCropped: 1 });
    }
  }

  private async handleDedupeFinalize(job: {
    importId: string;
    restaurantId: string;
  }): Promise<void> {
    await this.imports.markDuplicates(job.importId, job.restaurantId);
    await this.imports.refreshProgress(job.importId);
  }

  private async ensureFinalizeQueued(importId: string, restaurantId: string): Promise<void> {
    const pending = await this.prisma.menuImportJob.count({
      where: {
        importId,
        status: {
          in: [MenuImportJobStatus.PENDING, MenuImportJobStatus.RUNNING],
        },
        kind: { not: MenuImportJobKind.DEDUPE_FINALIZE },
      },
    });
    if (pending > 0) {
      return;
    }

    await this.prisma.menuImportJob.upsert({
      where: {
        importId_idempotencyKey: {
          importId,
          idempotencyKey: `dedupe-finalize:${importId}`,
        },
      },
      create: {
        importId,
        restaurantId,
        kind: MenuImportJobKind.DEDUPE_FINALIZE,
        status: MenuImportJobStatus.PENDING,
        idempotencyKey: `dedupe-finalize:${importId}`,
      },
      update: {},
    });
  }
}
