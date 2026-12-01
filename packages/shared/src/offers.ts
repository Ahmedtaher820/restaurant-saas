import { z } from 'zod';

import { DiscountType, OfferKind } from './enums';
import { i18nNameSchema } from './tenant';

export { DiscountType, OfferKind };

const timeHmSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Expected HH:mm')
  .optional()
  .nullable();

export const offerProductInputSchema = z
  .object({
    productId: z.string().uuid(),
    quantity: z.number().int().positive().max(99).default(1),
    sortOrder: z.number().int().min(0).max(10_000).optional(),
  })
  .strict();

const offerFieldsSchema = z
  .object({
    kind: z.nativeEnum(OfferKind).default(OfferKind.DISCOUNT),
    titleI18n: i18nNameSchema,
    descriptionI18n: i18nNameSchema.optional(),
    discountType: z.nativeEnum(DiscountType),
    discountValue: z.number().int().nonnegative(),
    originalPriceMinor: z.number().int().positive().optional().nullable(),
    discountedPriceMinor: z.number().int().nonnegative().optional().nullable(),
    startsAt: z.string().datetime(),
    endsAt: z.string().datetime().optional().nullable(),
    activeDays: z.array(z.number().int().min(0).max(6)).max(7).optional().nullable(),
    activeTimeStart: timeHmSchema,
    activeTimeEnd: timeHmSchema,
    isActive: z.boolean().optional(),
    minOrderMinor: z.number().int().nonnegative().optional().nullable(),
    products: z.array(offerProductInputSchema).max(50).optional(),
  })
  .strict();

function refineOffer(
  value: {
    kind?: OfferKind;
    discountType?: DiscountType;
    discountValue?: number;
    products?: Array<{ productId: string; quantity: number }>;
    originalPriceMinor?: number | null;
    discountedPriceMinor?: number | null;
    activeTimeStart?: string | null;
    activeTimeEnd?: string | null;
  },
  ctx: z.RefinementCtx,
): void {
  if (
    value.kind === OfferKind.DISCOUNT &&
    value.discountType === DiscountType.PERCENT &&
    value.discountValue != null &&
    value.discountValue > 100
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['discountValue'],
      message: 'Percent discount cannot exceed 100',
    });
  }
  if (value.kind === OfferKind.COMBO) {
    if (!value.products || value.products.length < 2) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['products'],
        message: 'Combo offers require at least two products',
      });
    }
    if (
      value.originalPriceMinor == null ||
      value.discountedPriceMinor == null ||
      value.discountedPriceMinor > value.originalPriceMinor
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['discountedPriceMinor'],
        message: 'Combo offers require originalPriceMinor >= discountedPriceMinor',
      });
    }
  }
  if (value.activeTimeStart && value.activeTimeEnd && value.activeTimeStart === value.activeTimeEnd) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['activeTimeEnd'],
      message: 'activeTimeEnd must differ from activeTimeStart',
    });
  }
}

export const createOfferSchema = offerFieldsSchema.superRefine(refineOffer);

export type CreateOfferInput = z.infer<typeof createOfferSchema>;

export const updateOfferSchema = offerFieldsSchema.partial().strict().superRefine(refineOffer);

export type UpdateOfferInput = z.infer<typeof updateOfferSchema>;

export const offerProductDtoSchema = z
  .object({
    productId: z.string().uuid(),
    quantity: z.number().int().positive(),
    sortOrder: z.number().int(),
    nameI18n: i18nNameSchema.optional(),
    unitPriceMinor: z.number().int().nonnegative().optional(),
  })
  .strict();

export const offerDtoSchema = z
  .object({
    id: z.string().uuid(),
    restaurantId: z.string().uuid(),
    kind: z.nativeEnum(OfferKind),
    titleI18n: i18nNameSchema,
    descriptionI18n: i18nNameSchema.nullable(),
    discountType: z.nativeEnum(DiscountType),
    discountValue: z.number().int().nonnegative(),
    originalPriceMinor: z.number().int().nullable(),
    discountedPriceMinor: z.number().int().nullable(),
    startsAt: z.string(),
    endsAt: z.string().nullable(),
    activeDays: z.array(z.number().int().min(0).max(6)).nullable(),
    activeTimeStart: z.string().nullable(),
    activeTimeEnd: z.string().nullable(),
    isActive: z.boolean(),
    minOrderMinor: z.number().int().nullable(),
    products: z.array(offerProductDtoSchema),
    createdAt: z.string(),
    updatedAt: z.string(),
  })
  .strict();

export type OfferDto = z.infer<typeof offerDtoSchema>;

/**
 * Computes discount minor units for a cart subtotal under a DISCOUNT offer.
 */
export function computeDiscountMinor(input: {
  discountType: DiscountType;
  discountValue: number;
  subtotalMinor: number;
}): number {
  if (input.subtotalMinor <= 0 || input.discountValue <= 0) {
    return 0;
  }
  if (input.discountType === DiscountType.PERCENT) {
    return Math.min(
      input.subtotalMinor,
      Math.floor((input.subtotalMinor * input.discountValue) / 100),
    );
  }
  return Math.min(input.subtotalMinor, input.discountValue);
}
