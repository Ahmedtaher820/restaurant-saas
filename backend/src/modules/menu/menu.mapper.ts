import type { Category, MediaAsset, Product } from '@restaurant-saas/prisma';
import {
  minorToAed,
  type CategoryDto,
  type ProductDto,
} from '@restaurant-saas/shared';

type CategoryRow = Category & { _count?: { products: number } };

/**
 * Maps a category row to the public DTO.
 */
export function toCategoryDto(row: CategoryRow): CategoryDto {
  return {
    id: row.id,
    restaurantId: row.restaurantId,
    nameI18n: row.nameI18n as CategoryDto['nameI18n'],
    descriptionI18n: (row.descriptionI18n as CategoryDto['descriptionI18n']) ?? null,
    sortOrder: row.sortOrder,
    isActive: row.isActive,
    productCount: row._count?.products,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

type ProductRow = Product & {
  imageAsset?: Pick<MediaAsset, 'publicUrl'> | null;
};

/**
 * Maps a product row to the public DTO (AED pricing).
 */
export function toProductDto(row: ProductRow): ProductDto {
  return {
    id: row.id,
    restaurantId: row.restaurantId,
    categoryId: row.categoryId,
    nameI18n: row.nameI18n as ProductDto['nameI18n'],
    descriptionI18n: (row.descriptionI18n as ProductDto['descriptionI18n']) ?? null,
    priceMinor: row.priceMinor,
    priceAed: minorToAed(row.priceMinor),
    currency: 'AED',
    imageAssetId: row.imageAssetId,
    imageUrl: row.imageAsset?.publicUrl ?? null,
    isAvailable: row.isAvailable,
    sortOrder: row.sortOrder,
    allergens: (row.allergens as string[] | null) ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
