import { createRequire } from 'node:module';

import { BadRequestException, Injectable } from '@nestjs/common';
import { createCanvas } from '@napi-rs/canvas';

import { loadEnv } from '../../config/env';

export interface RasterizedPage {
  pageIndex: number;
  mimeType: 'image/png';
  bytes: Buffer;
  rawText: string;
}

/**
 * Turns PDF bytes into per-page PNG images + text layer hints.
 */
@Injectable()
export class PdfRasterizerService {
  private readonly env = loadEnv();
  private readonly require = createRequire(__filename);

  async rasterize(pdfBytes: Buffer): Promise<RasterizedPage[]> {
    const pdfjs = this.require('pdfjs-dist/legacy/build/pdf.js') as {
      getDocument: (params: { data: Uint8Array; useSystemFonts?: boolean }) => {
        promise: Promise<{
          numPages: number;
          getPage: (n: number) => Promise<{
            getViewport: (opts: { scale: number }) => { width: number; height: number };
            render: (params: {
              canvasContext: unknown;
              viewport: { width: number; height: number };
              canvas?: unknown;
            }) => { promise: Promise<void> };
            getTextContent: () => Promise<{ items: Array<{ str?: string }> }>;
          }>;
        }>;
      };
      GlobalWorkerOptions?: { workerSrc?: string };
    };

    const loadingTask = pdfjs.getDocument({
      data: new Uint8Array(pdfBytes),
      useSystemFonts: true,
    });
    const doc = await loadingTask.promise;
    const maxPages = this.env.MENU_IMPORT_MAX_PAGES_PER_FILE;
    if (doc.numPages > maxPages) {
      throw new BadRequestException({
        code: 'MENU_IMPORT_PAGE_LIMIT',
        message: `PDF exceeds max pages (${maxPages})`,
      });
    }

    const pages: RasterizedPage[] = [];
    for (let pageIndex = 0; pageIndex < doc.numPages; pageIndex += 1) {
      const page = await doc.getPage(pageIndex + 1);
      const viewport = page.getViewport({ scale: 2 });
      const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
      const context = canvas.getContext('2d');
      await page.render({
        canvasContext: context as unknown as Record<string, unknown>,
        viewport,
        canvas,
      }).promise;

      const textContent = await page.getTextContent();
      const rawText = textContent.items
        .map((item) => item.str ?? '')
        .join('\n')
        .trim();

      pages.push({
        pageIndex,
        mimeType: 'image/png',
        bytes: canvas.toBuffer('image/png'),
        rawText,
      });
    }

    return pages;
  }
}
