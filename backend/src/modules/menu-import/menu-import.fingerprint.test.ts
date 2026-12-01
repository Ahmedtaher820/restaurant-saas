import { describe, expect, it } from 'vitest';

import {
  buildCategoryFingerprint,
  buildProductFingerprint,
} from './menu-import.fingerprint';

describe('menu import fingerprints', () => {
  it('normalizes bilingual product names and prices for dedupe', () => {
    const a = buildProductFingerprint({
      nameEn: 'Arabic Coffee',
      nameAr: 'قهوة عربية',
      priceMinor: 1800,
      sizeLabel: 'Large',
    });
    const b = buildProductFingerprint({
      nameEn: 'arabic   coffee',
      nameAr: 'something else',
      priceMinor: 1800,
      sizeLabel: 'large',
    });
    expect(a).toBe(b);
  });

  it('keeps missing prices distinct from priced items', () => {
    const priced = buildProductFingerprint({
      nameEn: 'Tea',
      priceMinor: 1200,
    });
    const missing = buildProductFingerprint({
      nameEn: 'Tea',
      priceMinor: null,
    });
    expect(priced).not.toBe(missing);
  });

  it('builds category fingerprints from either locale', () => {
    expect(
      buildCategoryFingerprint({ nameEn: 'Drinks', nameAr: null }),
    ).toBe(buildCategoryFingerprint({ nameEn: 'drinks', nameAr: 'مشروبات' }));
  });
});
