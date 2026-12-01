import type { Offer, OfferProduct, Product } from '@restaurant-saas/prisma';
import type { OfferDto, OfferKind, DiscountType } from '@restaurant-saas/shared';

type OfferRow = Offer & {
  products: Array<
    OfferProduct & {
      product?: Pick<Product, 'nameI18n' | 'priceMinor'> | null;
    }
  >;
};

/**
 * Maps Prisma offer aggregate to shared DTO.
 */
export function toOfferDto(row: OfferRow): OfferDto {
  return {
    id: row.id,
    restaurantId: row.restaurantId,
    kind: row.kind as OfferKind,
    titleI18n: row.titleI18n as OfferDto['titleI18n'],
    descriptionI18n: (row.descriptionI18n as OfferDto['descriptionI18n']) ?? null,
    discountType: row.discountType as DiscountType,
    discountValue: row.discountValue,
    originalPriceMinor: row.originalPriceMinor,
    discountedPriceMinor: row.discountedPriceMinor,
    startsAt: row.startsAt.toISOString(),
    endsAt: row.endsAt?.toISOString() ?? null,
    activeDays: Array.isArray(row.activeDays)
      ? (row.activeDays as number[])
      : null,
    activeTimeStart: row.activeTimeStart,
    activeTimeEnd: row.activeTimeEnd,
    isActive: row.isActive,
    minOrderMinor: row.minOrderMinor,
    products: row.products
      .slice()
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((item) => ({
        productId: item.productId,
        quantity: item.quantity,
        sortOrder: item.sortOrder,
        nameI18n: item.product
          ? (item.product.nameI18n as OfferDto['titleI18n'])
          : undefined,
        unitPriceMinor: item.product?.priceMinor,
      })),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
