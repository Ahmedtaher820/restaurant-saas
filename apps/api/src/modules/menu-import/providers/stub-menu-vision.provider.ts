import { Injectable } from '@nestjs/common';
import type { MenuExtractionResult } from '@restaurant-saas/shared';

import type { MenuVisionPageInput, MenuVisionProvider } from './menu-vision.provider';

/**
 * Deterministic local provider for tests/dev.
 * Parses obvious "Name - 12.50" lines from text hints; never invents fields.
 */
@Injectable()
export class StubMenuVisionProvider implements MenuVisionProvider {
  readonly name = 'stub';

  async extractMenuPage(input: MenuVisionPageInput): Promise<MenuExtractionResult> {
    const text = (input.rawTextHint ?? '').trim();
    const products: MenuExtractionResult['products'] = [];

    if (text) {
      const lines = text
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);

      let currentCategory: { ar: string | null; en: string | null; confidence: number | null } = {
        ar: null,
        en: 'Imported',
        confidence: 0.4,
      };

      for (const line of lines) {
        if (/^#\s*/.test(line) || /^category:/i.test(line)) {
          const name = line.replace(/^#\s*/i, '').replace(/^category:\s*/i, '').trim();
          currentCategory = {
            ar: null,
            en: name || null,
            confidence: name ? 0.7 : null,
          };
          continue;
        }

        const priced = line.match(/^(.+?)\s*[-–—]\s*(\d+(?:\.\d{1,2})?)\s*(AED|USD|EUR)?$/i);
        if (priced) {
          const name = priced[1]?.trim() ?? '';
          const major = Number(priced[2]);
          const currency = (priced[3] ?? 'AED').toUpperCase();
          products.push({
            categoryName: currentCategory,
            name: {
              ar: null,
              en: name || null,
              confidence: name ? 0.75 : null,
            },
            description: {
              ar: null,
              en: null,
              confidence: null,
            },
            priceMinor: Number.isFinite(major) ? Math.round(major * 100) : null,
            currency: currency.length === 3 ? currency : 'AED',
            priceConfidence: Number.isFinite(major) ? 0.8 : null,
            sizeLabel: null,
            variants: null,
            addOns: null,
            extras: null,
            isCombo: false,
            imageRegion: null,
          });
          continue;
        }

        // Name-only lines are kept without inventing a price.
        if (line.length >= 2 && !/^\d+$/.test(line)) {
          products.push({
            categoryName: currentCategory,
            name: { ar: null, en: line, confidence: 0.55 },
            description: { ar: null, en: null, confidence: null },
            priceMinor: null,
            currency: null,
            priceConfidence: null,
            sizeLabel: null,
            variants: null,
            addOns: null,
            extras: null,
            isCombo: false,
            imageRegion: null,
          });
        }
      }
    }

    // Optional synthetic product-photo region for image fixtures used in tests.
    if (input.mimeType.startsWith('image/') && products[0] && !products[0].imageRegion) {
      products[0] = {
        ...products[0],
        imageRegion: {
          x: 0.05,
          y: 0.05,
          width: 0.35,
          height: 0.35,
          kind: 'product_photo',
          confidence: 0.8,
          associatedProductName: products[0].name.en,
        },
      };
    }

    return {
      products,
      notes: text
        ? []
        : ['No OCR text hint available; stub provider returned an empty extraction.'],
      provider: this.name,
      model: 'stub-v1',
    };
  }
}
