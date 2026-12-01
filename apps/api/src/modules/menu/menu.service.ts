import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { MediaPurpose, Prisma } from '@restaurant-saas/prisma';
import {
  DEFAULT_BRANDING,
  brandingSettingsSchema,
  minorToAed,
  resolvePriceMinor,
  type AttachProductImageInput,
  type CategoryDto,
  type CreateCategoryInput,
  type CreateProductInput,
  type ProductDto,
  type PublicRestaurantMenuDto,
  type ReorderCategoriesInput,
  type UpdateCategoryInput,
  type UpdateProductInput,
} from '@restaurant-saas/shared';

import { PrismaService } from '../../prisma/prisma.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { toCategoryDto, toProductDto } from './menu.mapper';

const productInclude = {
  imageAsset: { select: { publicUrl: true } },
} as const;

/**
 * Tenant-scoped category and product management.
 */
@Injectable()
export class MenuService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Public customer menu for an active restaurant slug.
   * Returns only active categories and available products with server prices.
   */
  async getPublicMenuBySlug(slug: string): Promise<PublicRestaurantMenuDto> {
    const restaurant = await this.prisma.restaurant.findFirst({
      where: { slug, deletedAt: null, isActive: true },
      include: {
        logoAsset: { select: { publicUrl: true } },
        coverAsset: { select: { publicUrl: true } },
      },
    });
    if (!restaurant) {
      throw new NotFoundException({
        code: 'RESTAURANT_NOT_FOUND',
        message: 'Restaurant not found',
      });
    }

    const categories = await this.prisma.category.findMany({
      where: { restaurantId: restaurant.id, deletedAt: null, isActive: true },
      include: {
        products: {
          where: { deletedAt: null, isAvailable: true },
          include: productInclude,
          orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
        },
      },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    });

    const settings =
      restaurant.settings && typeof restaurant.settings === 'object' && !Array.isArray(restaurant.settings)
        ? (restaurant.settings as Record<string, unknown>)
        : {};
    const branding = brandingSettingsSchema
      .catch(DEFAULT_BRANDING)
      .parse(settings.branding);

    return {
      restaurantId: restaurant.id,
      slug: restaurant.slug,
      nameI18n: restaurant.nameI18n as PublicRestaurantMenuDto['nameI18n'],
      descriptionI18n:
        (restaurant.descriptionI18n as PublicRestaurantMenuDto['descriptionI18n']) ?? null,
      defaultLocale: restaurant.defaultLocale as 'ar' | 'en',
      currency: restaurant.currency,
      logoUrl: restaurant.logoAsset?.publicUrl ?? null,
      coverUrl: restaurant.coverAsset?.publicUrl ?? null,
      branding,
      categories: categories.map((category) => ({
        id: category.id,
        nameI18n: category.nameI18n as PublicRestaurantMenuDto['categories'][number]['nameI18n'],
        descriptionI18n:
          (category.descriptionI18n as PublicRestaurantMenuDto['categories'][number]['descriptionI18n']) ??
          null,
        sortOrder: category.sortOrder,
        products: category.products.map((product) => ({
          id: product.id,
          categoryId: product.categoryId,
          nameI18n: product.nameI18n as PublicRestaurantMenuDto['categories'][number]['products'][number]['nameI18n'],
          descriptionI18n:
            (product.descriptionI18n as PublicRestaurantMenuDto['categories'][number]['products'][number]['descriptionI18n']) ??
            null,
          priceMinor: product.priceMinor,
          priceAed: minorToAed(product.priceMinor),
          currency: 'AED' as const,
          imageUrl: product.imageAsset?.publicUrl ?? null,
          sortOrder: product.sortOrder,
        })),
      })),
    };
  }

  /**
   * Lists categories for a restaurant (non-deleted), ordered by sortOrder.
   */
  async listCategories(restaurantId: string): Promise<CategoryDto[]> {
    const rows = await this.prisma.category.findMany({
      where: { restaurantId, deletedAt: null },
      include: {
        _count: {
          select: { products: { where: { deletedAt: null } } },
        },
      },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    });
    return rows.map(toCategoryDto);
  }

  /**
   * Creates a category owned by the restaurant.
   */
  async createCategory(
    restaurantId: string,
    input: CreateCategoryInput,
    actor: AuthenticatedUser,
  ): Promise<CategoryDto> {
    const sortOrder =
      input.sortOrder ??
      (await this.nextCategorySortOrder(restaurantId));

    const created = await this.prisma.$transaction(async (tx) => {
      const row = await tx.category.create({
        data: {
          restaurantId,
          nameI18n: input.nameI18n,
          descriptionI18n: input.descriptionI18n ?? undefined,
          sortOrder,
          isActive: input.isActive ?? true,
        },
        include: {
          _count: { select: { products: true } },
        },
      });
      await tx.auditLog.create({
        data: {
          actorUserId: actor.id,
          restaurantId,
          action: 'CATEGORY_CREATE',
          resourceType: 'category',
          resourceId: row.id,
          meta: { sortOrder },
        },
      });
      return row;
    });

    return toCategoryDto(created);
  }

  /**
   * Updates a category after verifying restaurant ownership.
   */
  async updateCategory(
    restaurantId: string,
    categoryId: string,
    input: UpdateCategoryInput,
    actor: AuthenticatedUser,
  ): Promise<CategoryDto> {
    await this.requireCategory(restaurantId, categoryId);

    const updated = await this.prisma.$transaction(async (tx) => {
      const data: Prisma.CategoryUpdateInput = {
        sortOrder: input.sortOrder,
        isActive: input.isActive,
      };
      if (input.nameI18n !== undefined) {
        data.nameI18n = input.nameI18n;
      }
      if (input.descriptionI18n !== undefined) {
        data.descriptionI18n =
          input.descriptionI18n === null ? Prisma.DbNull : input.descriptionI18n;
      }

      const row = await tx.category.update({
        where: { id: categoryId },
        data,
        include: {
          _count: {
            select: { products: { where: { deletedAt: null } } },
          },
        },
      });
      await tx.auditLog.create({
        data: {
          actorUserId: actor.id,
          restaurantId,
          action: 'CATEGORY_UPDATE',
          resourceType: 'category',
          resourceId: categoryId,
          meta: { fields: Object.keys(input) },
        },
      });
      return row;
    });

    return toCategoryDto(updated);
  }

  /**
   * Soft-deletes a category owned by the restaurant.
   */
  async deleteCategory(
    restaurantId: string,
    categoryId: string,
    actor: AuthenticatedUser,
  ): Promise<void> {
    await this.requireCategory(restaurantId, categoryId);
    const activeProducts = await this.prisma.product.count({
      where: { restaurantId, categoryId, deletedAt: null },
    });
    if (activeProducts > 0) {
      throw new BadRequestException({
        code: 'CATEGORY_HAS_PRODUCTS',
        message: 'Move or delete products before deleting this category',
      });
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.category.update({
        where: { id: categoryId },
        data: { deletedAt: new Date(), isActive: false },
      });
      await tx.auditLog.create({
        data: {
          actorUserId: actor.id,
          restaurantId,
          action: 'CATEGORY_SOFT_DELETE',
          resourceType: 'category',
          resourceId: categoryId,
          meta: {},
        },
      });
    });
  }

  /**
   * Reorders categories by rewriting sortOrder from the provided id list.
   */
  async reorderCategories(
    restaurantId: string,
    input: ReorderCategoriesInput,
    actor: AuthenticatedUser,
  ): Promise<CategoryDto[]> {
    const existing = await this.prisma.category.findMany({
      where: { restaurantId, deletedAt: null },
      select: { id: true },
    });
    const existingIds = new Set(existing.map((row) => row.id));
    if (input.orderedIds.length !== existingIds.size) {
      throw new BadRequestException({
        code: 'CATEGORY_REORDER_MISMATCH',
        message: 'orderedIds must include every active category exactly once',
      });
    }
    for (const id of input.orderedIds) {
      if (!existingIds.has(id)) {
        throw new BadRequestException({
          code: 'CATEGORY_REORDER_FOREIGN',
          message: 'orderedIds contains a category outside this restaurant',
        });
      }
    }

    await this.prisma.$transaction(async (tx) => {
      for (const [index, id] of input.orderedIds.entries()) {
        await tx.category.update({
          where: { id },
          data: { sortOrder: index },
        });
      }
      await tx.auditLog.create({
        data: {
          actorUserId: actor.id,
          restaurantId,
          action: 'CATEGORY_REORDER',
          resourceType: 'category',
          resourceId: restaurantId,
          meta: { orderedIds: input.orderedIds },
        },
      });
    });

    return this.listCategories(restaurantId);
  }

  /**
   * Lists products for a restaurant, optionally filtered by category.
   */
  async listProducts(restaurantId: string, categoryId?: string): Promise<ProductDto[]> {
    if (categoryId) {
      await this.requireCategory(restaurantId, categoryId);
    }
    const rows = await this.prisma.product.findMany({
      where: {
        restaurantId,
        deletedAt: null,
        ...(categoryId ? { categoryId } : {}),
      },
      include: productInclude,
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    });
    return rows.map(toProductDto);
  }

  /**
   * Fetches one product with ownership check.
   */
  async getProduct(restaurantId: string, productId: string): Promise<ProductDto> {
    const row = await this.requireProduct(restaurantId, productId);
    return toProductDto(row);
  }

  /**
   * Creates a product in a restaurant-owned category. Prices are AED fils.
   */
  async createProduct(
    restaurantId: string,
    input: CreateProductInput,
    actor: AuthenticatedUser,
  ): Promise<ProductDto> {
    await this.requireCategory(restaurantId, input.categoryId);
    if (input.imageAssetId) {
      await this.requireProductImage(restaurantId, input.imageAssetId);
    }

    const priceMinor = resolvePriceMinor(input);
    const sortOrder =
      input.sortOrder ?? (await this.nextProductSortOrder(restaurantId, input.categoryId));

    const created = await this.prisma.$transaction(async (tx) => {
      const row = await tx.product.create({
        data: {
          restaurantId,
          categoryId: input.categoryId,
          nameI18n: input.nameI18n,
          descriptionI18n: input.descriptionI18n ?? undefined,
          priceMinor,
          imageAssetId: input.imageAssetId,
          isAvailable: input.isAvailable ?? true,
          sortOrder,
          allergens: input.allergens ?? undefined,
          attributes: (input.attributes as Prisma.InputJsonValue | undefined) ?? undefined,
        },
        include: productInclude,
      });
      await tx.auditLog.create({
        data: {
          actorUserId: actor.id,
          restaurantId,
          action: 'PRODUCT_CREATE',
          resourceType: 'product',
          resourceId: row.id,
          meta: { priceMinor, categoryId: input.categoryId },
        },
      });
      return row;
    });

    return toProductDto(created);
  }

  /**
   * Updates a product after verifying restaurant ownership.
   */
  async updateProduct(
    restaurantId: string,
    productId: string,
    input: UpdateProductInput,
    actor: AuthenticatedUser,
  ): Promise<ProductDto> {
    await this.requireProduct(restaurantId, productId);

    if (input.categoryId) {
      await this.requireCategory(restaurantId, input.categoryId);
    }
    if (input.imageAssetId) {
      await this.requireProductImage(restaurantId, input.imageAssetId);
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const data: Prisma.ProductUpdateInput = {
        isAvailable: input.isAvailable,
        sortOrder: input.sortOrder,
      };
      if (input.categoryId !== undefined) {
        data.category = { connect: { id: input.categoryId } };
      }
      if (input.nameI18n !== undefined) {
        data.nameI18n = input.nameI18n;
      }
      if (input.descriptionI18n !== undefined) {
        data.descriptionI18n =
          input.descriptionI18n === null ? Prisma.DbNull : input.descriptionI18n;
      }
      if (input.priceAed !== undefined || input.priceMinor !== undefined) {
        data.priceMinor = resolvePriceMinor(input);
      }
      if (input.imageAssetId !== undefined) {
        data.imageAsset =
          input.imageAssetId === null
            ? { disconnect: true }
            : { connect: { id: input.imageAssetId } };
      }
      if (input.allergens !== undefined) {
        data.allergens =
          input.allergens === null ? Prisma.DbNull : input.allergens;
      }

      const row = await tx.product.update({
        where: { id: productId },
        data,
        include: productInclude,
      });
      await tx.auditLog.create({
        data: {
          actorUserId: actor.id,
          restaurantId,
          action: 'PRODUCT_UPDATE',
          resourceType: 'product',
          resourceId: productId,
          meta: { fields: Object.keys(input) },
        },
      });
      return row;
    });

    return toProductDto(updated);
  }

  /**
   * Soft-deletes a product.
   */
  async deleteProduct(
    restaurantId: string,
    productId: string,
    actor: AuthenticatedUser,
  ): Promise<void> {
    await this.requireProduct(restaurantId, productId);
    await this.prisma.$transaction(async (tx) => {
      await tx.product.update({
        where: { id: productId },
        data: { deletedAt: new Date(), isAvailable: false },
      });
      await tx.auditLog.create({
        data: {
          actorUserId: actor.id,
          restaurantId,
          action: 'PRODUCT_SOFT_DELETE',
          resourceType: 'product',
          resourceId: productId,
          meta: {},
        },
      });
    });
  }

  /**
   * Attaches a confirmed PRODUCT media asset to a product.
   */
  async attachProductImage(
    restaurantId: string,
    productId: string,
    input: AttachProductImageInput,
    actor: AuthenticatedUser,
  ): Promise<ProductDto> {
    await this.requireProduct(restaurantId, productId);
    await this.requireProductImage(restaurantId, input.mediaAssetId);
    return this.updateProduct(
      restaurantId,
      productId,
      { imageAssetId: input.mediaAssetId },
      actor,
    );
  }

  private async nextCategorySortOrder(restaurantId: string): Promise<number> {
    const last = await this.prisma.category.findFirst({
      where: { restaurantId, deletedAt: null },
      orderBy: { sortOrder: 'desc' },
      select: { sortOrder: true },
    });
    return (last?.sortOrder ?? -1) + 1;
  }

  private async nextProductSortOrder(
    restaurantId: string,
    categoryId: string,
  ): Promise<number> {
    const last = await this.prisma.product.findFirst({
      where: { restaurantId, categoryId, deletedAt: null },
      orderBy: { sortOrder: 'desc' },
      select: { sortOrder: true },
    });
    return (last?.sortOrder ?? -1) + 1;
  }

  private async requireCategory(restaurantId: string, categoryId: string) {
    const row = await this.prisma.category.findFirst({
      where: { id: categoryId, restaurantId, deletedAt: null },
    });
    if (!row) {
      throw new NotFoundException({
        code: 'CATEGORY_NOT_FOUND',
        message: 'Category not found for this restaurant',
      });
    }
    return row;
  }

  private async requireProduct(restaurantId: string, productId: string) {
    const row = await this.prisma.product.findFirst({
      where: { id: productId, restaurantId, deletedAt: null },
      include: productInclude,
    });
    if (!row) {
      throw new NotFoundException({
        code: 'PRODUCT_NOT_FOUND',
        message: 'Product not found for this restaurant',
      });
    }
    return row;
  }

  private async requireProductImage(restaurantId: string, mediaAssetId: string) {
    const asset = await this.prisma.mediaAsset.findFirst({
      where: {
        id: mediaAssetId,
        restaurantId,
        purpose: {
          in: [MediaPurpose.PRODUCT, MediaPurpose.MENU_IMPORT_CROP],
        },
      },
    });
    if (!asset) {
      throw new BadRequestException({
        code: 'PRODUCT_IMAGE_INVALID',
        message:
          'Media asset must be a PRODUCT or MENU_IMPORT_CROP image owned by this restaurant',
      });
    }
    return asset;
  }
}
