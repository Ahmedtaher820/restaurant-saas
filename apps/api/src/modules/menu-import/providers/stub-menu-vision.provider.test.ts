import { describe, expect, it } from 'vitest';

import { StubMenuVisionProvider } from './stub-menu-vision.provider';

describe('StubMenuVisionProvider', () => {
  const provider = new StubMenuVisionProvider();

  it('extracts priced lines and never invents missing prices', async () => {
    const result = await provider.extractMenuPage({
      restaurantId: '00000000-0000-4000-8000-000000000001',
      mimeType: 'image/png',
      imageBytes: Buffer.from('fake'),
      pageIndex: 0,
      rawTextHint: ['# Drinks', 'Arabic Coffee - 18.00 AED', 'Mystery Item'].join('\n'),
      translateMissing: true,
    });

    expect(result.products).toHaveLength(2);
    expect(result.products[0]?.priceMinor).toBe(1800);
    expect(result.products[1]?.name.en).toBe('Mystery Item');
    expect(result.products[1]?.priceMinor).toBeNull();
  });

  it('returns empty products for unclear images without inventing catalog rows', async () => {
    const result = await provider.extractMenuPage({
      restaurantId: '00000000-0000-4000-8000-000000000001',
      mimeType: 'image/jpeg',
      imageBytes: Buffer.from('unclear'),
      pageIndex: 0,
      rawTextHint: '',
      translateMissing: false,
    });
    expect(result.products).toEqual([]);
    expect(result.notes.length).toBeGreaterThan(0);
  });
});
