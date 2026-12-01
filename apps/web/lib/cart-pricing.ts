import type { LocalCartLine, PublicProductDto, PublicRestaurantMenuDto } from '@restaurant-saas/shared';

/**
 * Builds a product id → catalog entry map from the public menu payload.
 */
export function indexPublicProducts(
  menu: PublicRestaurantMenuDto,
): Map<string, PublicProductDto> {
  const map = new Map<string, PublicProductDto>();
  for (const category of menu.categories) {
    for (const product of category.products) {
      map.set(product.id, product);
    }
  }
  return map;
}

export interface PricedCartLine {
  productId: string;
  quantity: number;
  nameI18n: PublicProductDto['nameI18n'];
  unitPriceMinor: number;
  lineTotalMinor: number;
  currency: 'AED';
  imageUrl: string | null;
}

/**
 * Prices cart lines using server catalog data only. Unknown products are dropped.
 */
export function priceCartLines(
  lines: LocalCartLine[],
  catalog: Map<string, PublicProductDto>,
): PricedCartLine[] {
  const priced: PricedCartLine[] = [];
  for (const line of lines) {
    const product = catalog.get(line.productId);
    if (!product) {
      continue;
    }
    priced.push({
      productId: product.id,
      quantity: line.quantity,
      nameI18n: product.nameI18n,
      unitPriceMinor: product.priceMinor,
      lineTotalMinor: product.priceMinor * line.quantity,
      currency: 'AED',
      imageUrl: product.imageUrl,
    });
  }
  return priced;
}

/**
 * Sums priced cart lines in fils.
 */
export function sumCartMinor(lines: PricedCartLine[]): number {
  return lines.reduce((total, line) => total + line.lineTotalMinor, 0);
}
