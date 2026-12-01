import { createHash } from 'node:crypto';

import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  MediaPurpose,
  MenuImportDraftStatus,
  MenuImportFileStatus,
  MenuImportJobKind,
  MenuImportJobStatus,
  MenuImportStatus,
  Prisma,
} from '@restaurant-saas/prisma';
import {
  MediaPurpose as SharedMediaPurpose,
  menuImportOptionsSchema,
  menuImportProgressSchema,
  type CreateMenuImportInput,
  type MenuImportConfirmFileInput,
  type MenuImportDto,
  type MenuImportPresignInput,
  type PublishMenuImportInput,
  type UpdateDraftCategoryInput,
  type UpdateDraftProductInput,
} from '@restaurant-saas/shared';

import { loadEnv } from '../../config/env';
import { PrismaService } from '../../prisma/prisma.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { MediaStorageService } from '../media/media-storage.service';
import { MenuService } from '../menu/menu.service';
import {
  buildCategoryFingerprint,
  buildProductFingerprint,
} from './menu-import.fingerprint';
import { toMenuImportDto } from './menu-import.mapper';

const importInclude = {
  sourceFiles: { include: { mediaAsset: true }, orderBy: { createdAt: 'asc' as const } },
  draftCategories: { orderBy: { sortOrder: 'asc' as const } },
  draftProducts: {
    include: { croppedImageAsset: true },
    orderBy: { createdAt: 'asc' as const },
  },
} as const;

/**
 * Admin-facing menu import orchestration (upload → queue → review → publish).
 * AI work runs asynchronously via MenuImportWorkerService.
 */
@Injectable()
export class MenuImportService {
  private readonly env = loadEnv();

  constructor(
    private readonly prisma: PrismaService,
    private readonly mediaStorage: MediaStorageService,
    private readonly menu: MenuService,
  ) {}

  assertEnabled(): void {
    if (!this.env.MENU_IMPORT_ENABLED) {
      throw new ForbiddenException({
        code: 'MENU_IMPORT_DISABLED',
        message: 'Menu import is disabled',
      });
    }
  }

  async createImport(
    restaurantId: string,
    input: CreateMenuImportInput,
    actor: AuthenticatedUser,
  ): Promise<MenuImportDto> {
    this.assertEnabled();
    const options = menuImportOptionsSchema.parse(input.options ?? {});
    const created = await this.prisma.menuImport.create({
      data: {
        restaurantId,
        createdById: actor.id,
        status: MenuImportStatus.OPEN,
        options,
        progress: menuImportProgressSchema.parse({}),
      },
      include: importInclude,
    });
    await this.prisma.auditLog.create({
      data: {
        actorUserId: actor.id,
        restaurantId,
        action: 'MENU_IMPORT_CREATE',
        resourceType: 'menu_import',
        resourceId: created.id,
        meta: { options },
      },
    });
    return toMenuImportDto(created);
  }

  async listImports(restaurantId: string): Promise<MenuImportDto[]> {
    const rows = await this.prisma.menuImport.findMany({
      where: { restaurantId },
      include: importInclude,
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return rows.map(toMenuImportDto);
  }

  async getImport(restaurantId: string, importId: string): Promise<MenuImportDto> {
    return toMenuImportDto(await this.requireImport(restaurantId, importId));
  }

  async presignSourceFile(
    restaurantId: string,
    importId: string,
    input: MenuImportPresignInput,
  ) {
    this.assertEnabled();
    const row = await this.requireImport(restaurantId, importId);
    if (row.status === MenuImportStatus.PUBLISHED || row.status === MenuImportStatus.CANCELLED) {
      throw new BadRequestException({
        code: 'MENU_IMPORT_CLOSED',
        message: 'Cannot upload to a closed import',
      });
    }
    if (row.sourceFiles.length >= this.env.MENU_IMPORT_MAX_FILES_PER_IMPORT) {
      throw new BadRequestException({
        code: 'MENU_IMPORT_FILE_LIMIT',
        message: 'Too many files for this import',
      });
    }
    if (input.byteSize > this.env.MENU_IMPORT_MAX_FILE_BYTES) {
      throw new BadRequestException({
        code: 'MENU_IMPORT_FILE_TOO_LARGE',
        message: 'File exceeds configured byte limit',
      });
    }
    await this.assertDailyQuota(restaurantId, 1);

    return this.mediaStorage.createPresign({
      restaurantId,
      purpose: SharedMediaPurpose.MENU_IMPORT_SOURCE,
      mimeType: input.mimeType,
      byteSize: input.byteSize,
      fileName: input.fileName,
    });
  }

  async confirmSourceFile(
    restaurantId: string,
    importId: string,
    input: MenuImportConfirmFileInput,
    actor: AuthenticatedUser,
  ): Promise<MenuImportDto> {
    this.assertEnabled();
    const row = await this.requireImport(restaurantId, importId);
    this.mediaStorage.assertTenantObjectKey(restaurantId, input.objectKey);

    const existing = await this.prisma.menuImportSourceFile.findUnique({
      where: {
        importId_contentHash: {
          importId,
          contentHash: input.contentHash,
        },
      },
    });
    if (existing) {
      // Idempotent confirm: same file hash does not create duplicates.
      return this.getImport(restaurantId, importId);
    }

    if (row.sourceFiles.length >= this.env.MENU_IMPORT_MAX_FILES_PER_IMPORT) {
      throw new BadRequestException({
        code: 'MENU_IMPORT_FILE_LIMIT',
        message: 'Too many files for this import',
      });
    }

    const media = await this.prisma.mediaAsset.create({
      data: {
        restaurantId,
        objectKey: input.objectKey,
        publicUrl: this.mediaStorage.publicUrlForKey(input.objectKey),
        mimeType: input.mimeType,
        byteSize: input.byteSize,
        purpose: MediaPurpose.MENU_IMPORT_SOURCE,
        createdById: actor.id,
      },
    });

    const sourceFile = await this.prisma.menuImportSourceFile.create({
      data: {
        importId,
        restaurantId,
        mediaAssetId: media.id,
        fileName: input.fileName,
        mimeType: input.mimeType,
        byteSize: input.byteSize,
        contentHash: input.contentHash,
        status: MenuImportFileStatus.QUEUED,
      },
    });

    await this.prisma.menuImportJob.create({
      data: {
        importId,
        restaurantId,
        sourceFileId: sourceFile.id,
        kind: MenuImportJobKind.PARSE_FILE,
        status: MenuImportJobStatus.PENDING,
        idempotencyKey: `parse-file:${sourceFile.id}`,
      },
    });

    await this.prisma.menuImport.update({
      where: { id: importId },
      data: {
        status:
          row.status === MenuImportStatus.OPEN || row.status === MenuImportStatus.NEEDS_REVIEW
            ? MenuImportStatus.QUEUED
            : row.status,
      },
    });

    await this.refreshProgress(importId);
    return this.getImport(restaurantId, importId);
  }

  async retryFailed(
    restaurantId: string,
    importId: string,
    actor: AuthenticatedUser,
  ): Promise<MenuImportDto> {
    this.assertEnabled();
    await this.requireImport(restaurantId, importId);

    const failedJobs = await this.prisma.menuImportJob.findMany({
      where: {
        importId,
        restaurantId,
        status: MenuImportJobStatus.FAILED,
      },
    });

    for (const job of failedJobs) {
      if (job.attempts >= job.maxAttempts) {
        await this.prisma.menuImportJob.update({
          where: { id: job.id },
          data: {
            status: MenuImportJobStatus.PENDING,
            attempts: 0,
            lockedAt: null,
            lockedBy: null,
            lastError: null,
          },
        });
      } else {
        await this.prisma.menuImportJob.update({
          where: { id: job.id },
          data: {
            status: MenuImportJobStatus.PENDING,
            lockedAt: null,
            lockedBy: null,
          },
        });
      }
    }

    await this.prisma.menuImport.update({
      where: { id: importId },
      data: { status: MenuImportStatus.QUEUED, errorSummary: null },
    });
    await this.prisma.auditLog.create({
      data: {
        actorUserId: actor.id,
        restaurantId,
        action: 'MENU_IMPORT_RETRY',
        resourceType: 'menu_import',
        resourceId: importId,
        meta: { failedJobs: failedJobs.length },
      },
    });
    await this.refreshProgress(importId);
    return this.getImport(restaurantId, importId);
  }

  async updateDraftProduct(
    restaurantId: string,
    importId: string,
    productId: string,
    input: UpdateDraftProductInput,
  ): Promise<MenuImportDto> {
    await this.requireImport(restaurantId, importId);
    const product = await this.prisma.menuImportDraftProduct.findFirst({
      where: { id: productId, importId, restaurantId },
    });
    if (!product) {
      throw new NotFoundException({
        code: 'MENU_IMPORT_DRAFT_PRODUCT_NOT_FOUND',
        message: 'Draft product not found',
      });
    }
    if (product.status === MenuImportDraftStatus.PUBLISHED) {
      throw new BadRequestException({
        code: 'MENU_IMPORT_ALREADY_PUBLISHED',
        message: 'Published draft products cannot be edited',
      });
    }

    await this.prisma.menuImportDraftProduct.update({
      where: { id: productId },
      data: {
        nameI18n: input.nameI18n ?? undefined,
        descriptionI18n:
          input.descriptionI18n === undefined
            ? undefined
            : input.descriptionI18n === null
              ? Prisma.DbNull
              : (input.descriptionI18n as Prisma.InputJsonValue),
        priceMinor: input.priceMinor === undefined ? undefined : input.priceMinor,
        currency: input.currency === undefined ? undefined : input.currency,
        sizeLabel: input.sizeLabel === undefined ? undefined : input.sizeLabel,
        variants:
          input.variants === undefined
            ? undefined
            : input.variants === null
              ? Prisma.DbNull
              : (input.variants as Prisma.InputJsonValue),
        addOns:
          input.addOns === undefined
            ? undefined
            : input.addOns === null
              ? Prisma.DbNull
              : (input.addOns as Prisma.InputJsonValue),
        extras:
          input.extras === undefined
            ? undefined
            : input.extras === null
              ? Prisma.DbNull
              : (input.extras as Prisma.InputJsonValue),
        isCombo: input.isCombo,
        draftCategoryId:
          input.draftCategoryId === undefined ? undefined : input.draftCategoryId,
        status: input.status,
        imageStatus: input.imageStatus,
      },
    });

    return this.getImport(restaurantId, importId);
  }

  async updateDraftCategory(
    restaurantId: string,
    importId: string,
    categoryId: string,
    input: UpdateDraftCategoryInput,
  ): Promise<MenuImportDto> {
    await this.requireImport(restaurantId, importId);
    const category = await this.prisma.menuImportDraftCategory.findFirst({
      where: { id: categoryId, importId, restaurantId },
    });
    if (!category) {
      throw new NotFoundException({
        code: 'MENU_IMPORT_DRAFT_CATEGORY_NOT_FOUND',
        message: 'Draft category not found',
      });
    }

    await this.prisma.menuImportDraftCategory.update({
      where: { id: categoryId },
      data: {
        nameI18n: input.nameI18n ?? undefined,
        descriptionI18n:
          input.descriptionI18n === undefined
            ? undefined
            : input.descriptionI18n === null
              ? Prisma.DbNull
              : (input.descriptionI18n as Prisma.InputJsonValue),
        status: input.status,
      },
    });
    return this.getImport(restaurantId, importId);
  }

  async publish(
    restaurantId: string,
    importId: string,
    input: PublishMenuImportInput,
    actor: AuthenticatedUser,
  ): Promise<MenuImportDto> {
    this.assertEnabled();
    const row = await this.requireImport(restaurantId, importId);
    if (row.status === MenuImportStatus.PUBLISHED) {
      return toMenuImportDto(row);
    }

    const products = row.draftProducts.filter((product) => {
      if (product.status === MenuImportDraftStatus.SKIPPED_DUPLICATE) {
        return false;
      }
      if (product.status === MenuImportDraftStatus.REJECTED) {
        return false;
      }
      if (product.status === MenuImportDraftStatus.PUBLISHED) {
        return false;
      }
      if (input.approvedOnly && product.status !== MenuImportDraftStatus.APPROVED) {
        return false;
      }
      return true;
    });

    for (const product of products) {
      const name = product.nameI18n as { ar?: string; en?: string };
      if (!name.ar?.trim() || !name.en?.trim()) {
        throw new BadRequestException({
          code: 'MENU_IMPORT_INCOMPLETE_NAME',
          message: `Draft product ${product.id} is missing AR/EN names`,
        });
      }
      if (product.priceMinor === null || product.priceMinor === undefined) {
        throw new BadRequestException({
          code: 'MENU_IMPORT_MISSING_PRICE',
          message: `Draft product ${product.id} has no price — fill it before publishing (never invent)`,
        });
      }
    }

    const categoryMap = new Map<string, string>();

    for (const category of row.draftCategories) {
      if (category.status === MenuImportDraftStatus.REJECTED) {
        continue;
      }
      if (input.approvedOnly && category.status !== MenuImportDraftStatus.APPROVED) {
        // Still publish if a product under it is included and category is DRAFT/APPROVED
        const used = products.some((product) => product.draftCategoryId === category.id);
        if (!used) {
          continue;
        }
      }
      if (category.publishedCategoryId) {
        categoryMap.set(category.id, category.publishedCategoryId);
        continue;
      }
      const nameI18n = category.nameI18n as { ar: string; en: string };
      const created = await this.menu.createCategory(
        restaurantId,
        {
          nameI18n: {
            ar: nameI18n.ar || nameI18n.en,
            en: nameI18n.en || nameI18n.ar,
          },
          descriptionI18n:
            (category.descriptionI18n as { ar: string; en: string } | null) ?? undefined,
          isActive: true,
        },
        actor,
      );
      categoryMap.set(category.id, created.id);
      await this.prisma.menuImportDraftCategory.update({
        where: { id: category.id },
        data: {
          publishedCategoryId: created.id,
          status: MenuImportDraftStatus.PUBLISHED,
        },
      });
    }

    // Ensure uncategorized bucket.
    let fallbackCategoryId = [...categoryMap.values()][0];
    if (!fallbackCategoryId) {
      const created = await this.menu.createCategory(
        restaurantId,
        {
          nameI18n: { ar: 'قائمة مستوردة', en: 'Imported menu' },
          isActive: true,
        },
        actor,
      );
      fallbackCategoryId = created.id;
    }

    for (const product of products) {
      if (product.publishedProductId) {
        continue;
      }
      const nameI18n = product.nameI18n as { ar: string; en: string };
      const categoryId =
        (product.draftCategoryId && categoryMap.get(product.draftCategoryId)) ||
        fallbackCategoryId;

      const imageAssetId =
        product.imageStatus === 'CONFIRMED' || product.imageStatus === 'CANDIDATE'
          ? product.croppedImageAssetId ?? undefined
          : undefined;

      const created = await this.menu.createProduct(
        restaurantId,
        {
          categoryId,
          nameI18n,
          descriptionI18n:
            (product.descriptionI18n as { ar: string; en: string } | null) ?? undefined,
          priceMinor: product.priceMinor!,
          imageAssetId,
          isAvailable: input.publishAsUnavailable ? false : true,
          attributes: {
            sizeLabel: product.sizeLabel,
            variants: product.variants,
            addOns: product.addOns,
            extras: product.extras,
            isCombo: product.isCombo,
            importedFrom: importId,
          },
        },
        actor,
      );

      await this.prisma.menuImportDraftProduct.update({
        where: { id: product.id },
        data: {
          publishedProductId: created.id,
          status: MenuImportDraftStatus.PUBLISHED,
        },
      });
    }

    await this.prisma.menuImport.update({
      where: { id: importId },
      data: {
        status: MenuImportStatus.PUBLISHED,
        publishedAt: new Date(),
      },
    });
    await this.prisma.auditLog.create({
      data: {
        actorUserId: actor.id,
        restaurantId,
        action: 'MENU_IMPORT_PUBLISH',
        resourceType: 'menu_import',
        resourceId: importId,
        meta: { productCount: products.length },
      },
    });

    return this.getImport(restaurantId, importId);
  }

  /**
   * Upserts extracted products into draft rows using fingerprints (retry-safe).
   */
  async upsertExtraction(input: {
    importId: string;
    restaurantId: string;
    sourceFileId: string;
    pageIndex: number;
    products: Array<{
      categoryName: { ar: string | null; en: string | null; confidence: number | null };
      name: { ar: string | null; en: string | null; confidence: number | null };
      description?: { ar: string | null; en: string | null; confidence: number | null };
      priceMinor: number | null;
      currency: string | null;
      priceConfidence: number | null;
      sizeLabel?: string | null;
      variants?: Record<string, unknown>[] | null;
      addOns?: Record<string, unknown>[] | null;
      extras?: Record<string, unknown>[] | null;
      isCombo?: boolean;
    }>;
  }): Promise<void> {
    const importRow = await this.prisma.menuImport.findUnique({
      where: { id: input.importId },
      select: { options: true },
    });
    const options = menuImportOptionsSchema.parse(importRow?.options ?? {});
    const forcedName = options.forcedCategoryName?.trim() || null;

    for (const product of input.products) {
      const nameAr = product.name.ar?.trim() || '';
      const nameEn = product.name.en?.trim() || '';
      if (!nameAr && !nameEn) {
        continue;
      }

      const categoryName = forcedName
        ? { ar: forcedName, en: forcedName, confidence: 1 }
        : product.categoryName;

      const categoryFingerprint = buildCategoryFingerprint({
        nameAr: categoryName.ar,
        nameEn: categoryName.en,
      });

      const draftCategory = await this.prisma.menuImportDraftCategory.upsert({
        where: {
          importId_fingerprint: {
            importId: input.importId,
            fingerprint: categoryFingerprint,
          },
        },
        create: {
          importId: input.importId,
          restaurantId: input.restaurantId,
          fingerprint: categoryFingerprint,
          nameI18n: {
            ar: categoryName.ar || categoryName.en || 'Uncategorized',
            en: categoryName.en || categoryName.ar || 'Uncategorized',
          },
          nameConfidence: categoryName.confidence,
          status: MenuImportDraftStatus.DRAFT,
        },
        update: {},
      });

      const fingerprint = buildProductFingerprint({
        nameAr,
        nameEn,
        priceMinor: product.priceMinor,
        sizeLabel: product.sizeLabel,
      });

      const existing = await this.prisma.menuImportDraftProduct.findUnique({
        where: {
          importId_fingerprint: {
            importId: input.importId,
            fingerprint,
          },
        },
      });

      if (existing) {
        const sourceFileIds = Array.isArray(existing.sourceFileIds)
          ? (existing.sourceFileIds as string[])
          : [];
        const sourcePageIndexes = Array.isArray(existing.sourcePageIndexes)
          ? (existing.sourcePageIndexes as number[])
          : [];
        await this.prisma.menuImportDraftProduct.update({
          where: { id: existing.id },
          data: {
            sourceFileIds: Array.from(new Set([...sourceFileIds, input.sourceFileId])),
            sourcePageIndexes: Array.from(
              new Set([...sourcePageIndexes, input.pageIndex]),
            ),
          },
        });
        continue;
      }

      await this.prisma.menuImportDraftProduct.create({
        data: {
          importId: input.importId,
          restaurantId: input.restaurantId,
          draftCategoryId: draftCategory.id,
          fingerprint,
          nameI18n: {
            ar: nameAr || nameEn,
            en: nameEn || nameAr,
          },
          descriptionI18n: product.description
            ? {
                ar: product.description.ar || '',
                en: product.description.en || '',
              }
            : undefined,
          priceMinor: product.priceMinor,
          currency: product.currency,
          sizeLabel: product.sizeLabel ?? null,
          variants: (product.variants as Prisma.InputJsonValue | undefined) ?? undefined,
          addOns: (product.addOns as Prisma.InputJsonValue | undefined) ?? undefined,
          extras: (product.extras as Prisma.InputJsonValue | undefined) ?? undefined,
          isCombo: product.isCombo ?? false,
          fieldConfidences: {
            name: product.name.confidence ?? 0,
            description: product.description?.confidence ?? 0,
            price: product.priceConfidence ?? 0,
            category: product.categoryName.confidence ?? 0,
          },
          sourceFileIds: [input.sourceFileId],
          sourcePageIndexes: [input.pageIndex],
          status: MenuImportDraftStatus.DRAFT,
        },
      });
    }
  }

  async markDuplicates(importId: string, restaurantId: string): Promise<void> {
    const products = await this.prisma.menuImportDraftProduct.findMany({
      where: { importId, restaurantId },
      orderBy: { createdAt: 'asc' },
    });

    const seen = new Map<string, string>();
    for (const product of products) {
      const key = buildProductFingerprint({
        nameAr: (product.nameI18n as { ar?: string }).ar,
        nameEn: (product.nameI18n as { en?: string }).en,
        priceMinor: product.priceMinor,
        sizeLabel: product.sizeLabel,
      });
      const first = seen.get(key);
      if (!first) {
        seen.set(key, product.id);
        continue;
      }
      if (product.id !== first) {
        await this.prisma.menuImportDraftProduct.update({
          where: { id: product.id },
          data: {
            duplicateOfId: first,
            status: MenuImportDraftStatus.SKIPPED_DUPLICATE,
          },
        });
      }
    }
  }

  async refreshProgress(importId: string): Promise<void> {
    const [files, pages, jobs] = await Promise.all([
      this.prisma.menuImportSourceFile.findMany({ where: { importId } }),
      this.prisma.menuImportPage.findMany({ where: { importId } }),
      this.prisma.menuImportJob.findMany({ where: { importId } }),
    ]);

    const progress = menuImportProgressSchema.parse({
      filesTotal: files.length,
      filesDone: files.filter((file) => file.status === MenuImportFileStatus.COMPLETED).length,
      filesFailed: files.filter((file) => file.status === MenuImportFileStatus.FAILED).length,
      pagesTotal: pages.length,
      pagesDone: pages.filter((page) => page.status === MenuImportFileStatus.COMPLETED).length,
      pagesFailed: pages.filter((page) => page.status === MenuImportFileStatus.FAILED).length,
      jobsPending: jobs.filter(
        (job) =>
          job.status === MenuImportJobStatus.PENDING ||
          job.status === MenuImportJobStatus.RUNNING,
      ).length,
      jobsFailed: jobs.filter((job) => job.status === MenuImportJobStatus.FAILED).length,
    });

    let status: MenuImportStatus | undefined;
    const importRow = await this.prisma.menuImport.findUnique({ where: { id: importId } });
    if (importRow && importRow.status !== MenuImportStatus.PUBLISHED) {
      if (progress.jobsPending > 0) {
        status = MenuImportStatus.PROCESSING;
      } else if (progress.jobsFailed > 0 && progress.pagesDone > 0) {
        status = MenuImportStatus.PARTIAL_FAILED;
      } else if (progress.jobsFailed > 0 && progress.pagesDone === 0) {
        status = MenuImportStatus.FAILED;
      } else if (progress.filesTotal > 0 && progress.jobsPending === 0) {
        status = MenuImportStatus.NEEDS_REVIEW;
      }
    }

    await this.prisma.menuImport.update({
      where: { id: importId },
      data: {
        progress,
        ...(status ? { status } : {}),
      },
    });
  }

  async incrementUsage(
    restaurantId: string,
    delta: {
      filesProcessed?: number;
      pagesProcessed?: number;
      aiCalls?: number;
      imagesCropped?: number;
    },
  ): Promise<void> {
    const day = new Date();
    day.setUTCHours(0, 0, 0, 0);
    await this.prisma.menuImportUsageDaily.upsert({
      where: {
        restaurantId_day: { restaurantId, day },
      },
      create: {
        restaurantId,
        day,
        filesProcessed: delta.filesProcessed ?? 0,
        pagesProcessed: delta.pagesProcessed ?? 0,
        aiCalls: delta.aiCalls ?? 0,
        imagesCropped: delta.imagesCropped ?? 0,
      },
      update: {
        filesProcessed: { increment: delta.filesProcessed ?? 0 },
        pagesProcessed: { increment: delta.pagesProcessed ?? 0 },
        aiCalls: { increment: delta.aiCalls ?? 0 },
        imagesCropped: { increment: delta.imagesCropped ?? 0 },
      },
    });
  }

  async assertDailyQuota(restaurantId: string, pagesToAdd: number): Promise<void> {
    const day = new Date();
    day.setUTCHours(0, 0, 0, 0);
    const usage = await this.prisma.menuImportUsageDaily.findUnique({
      where: { restaurantId_day: { restaurantId, day } },
    });
    const used = usage?.pagesProcessed ?? 0;
    if (used + pagesToAdd > this.env.MENU_IMPORT_MAX_PAGES_PER_DAY) {
      throw new BadRequestException({
        code: 'MENU_IMPORT_DAILY_QUOTA',
        message: 'Daily menu import page quota exceeded',
      });
    }
  }

  hashBytes(bytes: Buffer): string {
    return createHash('sha256').update(bytes).digest('hex');
  }

  private async requireImport(restaurantId: string, importId: string) {
    const row = await this.prisma.menuImport.findFirst({
      where: { id: importId, restaurantId },
      include: importInclude,
    });
    if (!row) {
      throw new NotFoundException({
        code: 'MENU_IMPORT_NOT_FOUND',
        message: 'Menu import not found',
      });
    }
    return row;
  }
}
