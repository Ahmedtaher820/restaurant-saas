import { describe, expect, it } from 'vitest';

import { priceCartLines, sumCartMinor } from './cart-pricing';

describe('cart pricing', () => {
  it('uses server catalog prices and ignores unknown products', () => {
    const catalog = new Map([
      [
        '00000000-0000-4000-8000-000000000001',
        {
          id: '00000000-0000-4000-8000-000000000001',
          categoryId: '00000000-0000-4000-8000-000000000010',
          nameI18n: { ar: 'شاي', en: 'Tea' },
          descriptionI18n: null,
          priceMinor: 1500,
          priceAed: 15,
          currency: 'AED' as const,
          imageUrl: null,
          sortOrder: 0,
        },
      ],
    ]);

    const priced = priceCartLines(
      [
        { productId: '00000000-0000-4000-8000-000000000001', quantity: 2 },
        { productId: '00000000-0000-4000-8000-000000000099', quantity: 5 },
      ],
      catalog,
    );

    expect(priced).toHaveLength(1);
    expect(priced[0]?.lineTotalMinor).toBe(3000);
    expect(sumCartMinor(priced)).toBe(3000);
  });
});
