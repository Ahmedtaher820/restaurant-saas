import { z } from 'zod';

import { i18nNameSchema } from './tenant';

/** Menu prices are stored as fils (1 AED = 100 fils). */
export const AED_MINOR_FACTOR = 100;

/**
 * Converts an AED major-unit amount to integer fils.
 */
export function aedToMinor(aed: number): number {
  return Math.round(aed * AED_MINOR_FACTOR);
}

/**
 * Converts integer fils to an AED major-unit amount.
 */
export const minorToAed = (minor: number): number => minor / AED_MINOR_FACTOR;

export const categorySchema = z
  .object({
    id: z.string().uuid(),
    restaurantId: z.string().uuid(),
    nameI18n: i18nNameSchema,
    descriptionI18n: i18nNameSchema.nullable(),
    sortOrder: z.number().int(),
    isActive: z.boolean(),
    productCount: z.number().int().nonnegative().optional(),
    createdAt: z.string(),
    updatedAt: z.string(),
  })
  .strict();

/** @see categorySchema */
export type CategoryDto = z.infer<typeof categorySchema>;

export const createCategorySchema = z
  .object({
    nameI18n: i18nNameSchema,
    descriptionI18n: i18nNameSchema.optional(),
    sortOrder: z.number().int().min(0).max(10_000).optional(),
    isActive: z.boolean().optional(),
  })
  .strict();

/** @see createCategorySchema */
export type CreateCategoryInput = z.infer<typeof createCategorySchema>;

export const updateCategorySchema = z
  .object({
    nameI18n: i18nNameSchema.optional(),
    descriptionI18n: i18nNameSchema.nullable().optional(),
    sortOrder: z.number().int().min(0).max(10_000).optional(),
    isActive: z.boolean().optional(),
  })
  .strict();

/** @see updateCategorySchema */
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;

export const reorderCategoriesSchema = z
  .object({
    orderedIds: z.array(z.string().uuid()).min(1).max(200),
  })
  .strict();

/** @see reorderCategoriesSchema */
export type ReorderCategoriesInput = z.infer<typeof reorderCategoriesSchema>;

export const productSchema = z
  .object({
    id: z.string().uuid(),
    restaurantId: z.string().uuid(),
    categoryId: z.string().uuid(),
    nameI18n: i18nNameSchema,
    descriptionI18n: i18nNameSchema.nullable(),
    /** Price in fils (AED × 100). */
    priceMinor: z.number().int().nonnegative(),
    /** Convenience major-unit AED amount for clients. */
    priceAed: z.number().nonnegative(),
    currency: z.literal('AED'),
    imageAssetId: z.string().uuid().nullable(),
    imageUrl: z.string().url().nullable(),
    isAvailable: z.boolean(),
    sortOrder: z.number().int(),
    allergens: z.array(z.string()).nullable(),
    createdAt: z.string(),
    updatedAt: z.string(),
  })
  .strict();

/** @see productSchema */
export type ProductDto = z.infer<typeof productSchema>;

export const createProductSchema = z
  .object({
    categoryId: z.string().uuid(),
    nameI18n: i18nNameSchema,
    descriptionI18n: i18nNameSchema.optional(),
    /** AED major units (e.g. 12.50). Converted to fils server-side when provided. */
    priceAed: z.number().positive().max(1_000_000).optional(),
    /** Prefer priceAed; priceMinor accepted for API clients that already use fils. */
    priceMinor: z.number().int().positive().max(100_000_000).optional(),
    imageAssetId: z.string().uuid().optional(),
    isAvailable: z.boolean().optional(),
    sortOrder: z.number().int().min(0).max(10_000).optional(),
    allergens: z.array(z.string().min(1).max(64)).max(32).optional(),
    attributes: z.record(z.unknown()).optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.priceAed === undefined && value.priceMinor === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Provide priceAed or priceMinor',
        path: ['priceAed'],
      });
    }
  });

/** @see createProductSchema */
export type CreateProductInput = z.infer<typeof createProductSchema>;

export const updateProductSchema = z
  .object({
    categoryId: z.string().uuid().optional(),
    nameI18n: i18nNameSchema.optional(),
    descriptionI18n: i18nNameSchema.nullable().optional(),
    priceAed: z.number().positive().max(1_000_000).optional(),
    priceMinor: z.number().int().positive().max(100_000_000).optional(),
    imageAssetId: z.string().uuid().nullable().optional(),
    isAvailable: z.boolean().optional(),
    sortOrder: z.number().int().min(0).max(10_000).optional(),
    allergens: z.array(z.string().min(1).max(64)).max(32).nullable().optional(),
  })
  .strict();

/** @see updateProductSchema */
export type UpdateProductInput = z.infer<typeof updateProductSchema>;

export const attachProductImageSchema = z
  .object({
    mediaAssetId: z.string().uuid(),
  })
  .strict();

/** @see attachProductImageSchema */
export type AttachProductImageInput = z.infer<typeof attachProductImageSchema>;

/**
 * Resolves a product price in fils from either AED or minor input.
 */
export function resolvePriceMinor(input: {
  priceAed?: number;
  priceMinor?: number;
}): number {
  if (input.priceMinor !== undefined) {
    return input.priceMinor;
  }
  if (input.priceAed !== undefined) {
    return aedToMinor(input.priceAed);
  }
  throw new Error('priceAed or priceMinor is required');
}
