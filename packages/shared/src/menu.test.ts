import { describe, expect, it } from 'vitest';

import { aedToMinor, createProductSchema, minorToAed, resolvePriceMinor } from './menu';

describe('menu pricing helpers', () => {
  it('converts AED to fils and back', () => {
    expect(aedToMinor(12.5)).toBe(1250);
    expect(minorToAed(1250)).toBe(12.5);
  });

  it('resolves priceMinor from priceAed', () => {
    expect(resolvePriceMinor({ priceAed: 9.99 })).toBe(999);
  });

  it('requires a price on create', () => {
    const parsed = createProductSchema.safeParse({
      categoryId: '00000000-0000-4000-8000-000000000001',
      nameI18n: { ar: 'شاي', en: 'Tea' },
    });
    expect(parsed.success).toBe(false);
  });
});
