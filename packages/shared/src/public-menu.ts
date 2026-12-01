import { z } from 'zod';

import { brandingSettingsSchema } from './dashboard';
import { i18nNameSchema } from './tenant';

/** Public product card — prices are always server-authored. */
export const publicProductSchema = z
  .object({
    id: z.string().uuid(),
    categoryId: z.string().uuid(),
    nameI18n: i18nNameSchema,
    descriptionI18n: i18nNameSchema.nullable(),
    priceMinor: z.number().int().nonnegative(),
    priceAed: z.number().nonnegative(),
    currency: z.literal('AED'),
    imageUrl: z.string().url().nullable(),
    sortOrder: z.number().int(),
  })
  .strict();

/** @see publicProductSchema */
export type PublicProductDto = z.infer<typeof publicProductSchema>;

export const publicCategorySchema = z
  .object({
    id: z.string().uuid(),
    nameI18n: i18nNameSchema,
    descriptionI18n: i18nNameSchema.nullable(),
    sortOrder: z.number().int(),
    products: z.array(publicProductSchema),
  })
  .strict();

/** @see publicCategorySchema */
export type PublicCategoryDto = z.infer<typeof publicCategorySchema>;

export const publicRestaurantMenuSchema = z
  .object({
    restaurantId: z.string().uuid(),
    slug: z.string(),
    nameI18n: i18nNameSchema,
    descriptionI18n: i18nNameSchema.nullable(),
    defaultLocale: z.enum(['ar', 'en']),
    currency: z.string().length(3),
    logoUrl: z.string().url().nullable(),
    coverUrl: z.string().url().nullable(),
    branding: brandingSettingsSchema,
    categories: z.array(publicCategorySchema),
  })
  .strict();

/** @see publicRestaurantMenuSchema */
export type PublicRestaurantMenuDto = z.infer<typeof publicRestaurantMenuSchema>;

/**
 * Cart lines store product ids + quantities only.
 * Prices are never trusted from the client — recompute from the public menu catalog.
 */
export const localCartLineSchema = z
  .object({
    productId: z.string().uuid(),
    quantity: z.number().int().positive().max(99),
  })
  .strict();

/** @see localCartLineSchema */
export type LocalCartLine = z.infer<typeof localCartLineSchema>;
