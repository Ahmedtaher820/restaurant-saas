import { z } from 'zod';

import { SubscriptionStatus, UserRole } from './enums';
import { i18nNameSchema } from './tenant';

export const BillingPeriod = {
  MONTHLY: 'MONTHLY',
  YEARLY: 'YEARLY',
  CUSTOM: 'CUSTOM',
} as const;
export type BillingPeriod = (typeof BillingPeriod)[keyof typeof BillingPeriod];

/** Canonical feature codes used by FeatureFlagGuard / seed. */
export const FeatureCode = {
  QR_ORDERING: 'QR_ORDERING',
  OFFERS: 'OFFERS',
  MENU_IMPORT: 'MENU_IMPORT',
  REALTIME_ORDERS: 'REALTIME_ORDERS',
} as const;
export type FeatureCode = (typeof FeatureCode)[keyof typeof FeatureCode];

export const platformUserSchema = z
  .object({
    id: z.string().uuid(),
    email: z.string().email(),
    fullName: z.string(),
    role: z.enum([UserRole.SUPER_ADMIN, UserRole.PLATFORM_SUPPORT]),
    isActive: z.boolean(),
    lastLoginAt: z.string().nullable(),
    createdAt: z.string(),
  })
  .strict();

export type PlatformUserDto = z.infer<typeof platformUserSchema>;

export const createPlatformUserSchema = z
  .object({
    email: z.string().email().max(320),
    fullName: z.string().min(1).max(200),
    password: z.string().min(8).max(128),
    role: z.enum([UserRole.SUPER_ADMIN, UserRole.PLATFORM_SUPPORT]),
  })
  .strict();

export type CreatePlatformUserInput = z.infer<typeof createPlatformUserSchema>;

export const updatePlatformUserSchema = z
  .object({
    fullName: z.string().min(1).max(200).optional(),
    role: z.enum([UserRole.SUPER_ADMIN, UserRole.PLATFORM_SUPPORT]).optional(),
    isActive: z.boolean().optional(),
    password: z.string().min(8).max(128).optional(),
  })
  .strict();

export type UpdatePlatformUserInput = z.infer<typeof updatePlatformUserSchema>;

export const subscriptionPlanSchema = z
  .object({
    id: z.string().uuid(),
    code: z.string(),
    nameI18n: i18nNameSchema,
    priceMinor: z.number().int().nonnegative(),
    currency: z.string().length(3),
    billingPeriod: z.nativeEnum(BillingPeriod),
    isActive: z.boolean(),
    limits: z.record(z.unknown()),
    featureCodes: z.array(z.string()),
    createdAt: z.string(),
    updatedAt: z.string(),
  })
  .strict();

export type SubscriptionPlanDto = z.infer<typeof subscriptionPlanSchema>;

export const createSubscriptionPlanSchema = z
  .object({
    code: z
      .string()
      .min(2)
      .max(64)
      .regex(/^[A-Z][A-Z0-9_]*$/, 'Plan code must be UPPER_SNAKE'),
    nameI18n: i18nNameSchema,
    priceMinor: z.number().int().nonnegative(),
    currency: z.literal('AED').default('AED'),
    billingPeriod: z.nativeEnum(BillingPeriod).default(BillingPeriod.MONTHLY),
    isActive: z.boolean().optional(),
    limits: z.record(z.unknown()).optional(),
    featureCodes: z.array(z.string().min(1).max(64)).default([]),
  })
  .strict();

export type CreateSubscriptionPlanInput = z.infer<typeof createSubscriptionPlanSchema>;

export const updateSubscriptionPlanSchema = createSubscriptionPlanSchema.partial().strict();
export type UpdateSubscriptionPlanInput = z.infer<typeof updateSubscriptionPlanSchema>;

export const featureDefinitionSchema = z
  .object({
    id: z.string().uuid(),
    code: z.string(),
    description: z.string(),
    defaultEnabled: z.boolean(),
  })
  .strict();

export type FeatureDefinitionDto = z.infer<typeof featureDefinitionSchema>;

export const restaurantFeatureOverrideSchema = z
  .object({
    featureCode: z.string(),
    enabled: z.boolean(),
  })
  .strict();

export type RestaurantFeatureOverrideInput = z.infer<
  typeof restaurantFeatureOverrideSchema
>;

export const setRestaurantFeaturesSchema = z
  .object({
    overrides: z.array(restaurantFeatureOverrideSchema).max(50),
  })
  .strict();

export type SetRestaurantFeaturesInput = z.infer<typeof setRestaurantFeaturesSchema>;

export const assignSubscriptionSchema = z
  .object({
    planId: z.string().uuid(),
    status: z.nativeEnum(SubscriptionStatus).default(SubscriptionStatus.ACTIVE),
    startsAt: z.string().datetime().optional(),
    endsAt: z.string().datetime().optional().nullable(),
  })
  .strict();

export type AssignSubscriptionInput = z.infer<typeof assignSubscriptionSchema>;

export const restaurantSubscriptionSchema = z
  .object({
    id: z.string().uuid(),
    restaurantId: z.string().uuid(),
    planId: z.string().uuid(),
    planCode: z.string(),
    status: z.nativeEnum(SubscriptionStatus),
    startsAt: z.string(),
    endsAt: z.string().nullable(),
    featureCodes: z.array(z.string()),
  })
  .strict();

export type RestaurantSubscriptionDto = z.infer<typeof restaurantSubscriptionSchema>;

export const restaurantActivationSchema = z
  .object({
    isActive: z.boolean(),
  })
  .strict();

export type RestaurantActivationInput = z.infer<typeof restaurantActivationSchema>;
