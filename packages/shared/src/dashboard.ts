import { z } from 'zod';

import { memberRoleSchema } from './tenant';

/** Branding colors stored under restaurant.settings.branding. */
export const brandingSettingsSchema = z
  .object({
    primaryColor: z
      .string()
      .regex(/^#[0-9A-Fa-f]{6}$/, 'Use a hex color like #0F6A5A'),
    secondaryColor: z
      .string()
      .regex(/^#[0-9A-Fa-f]{6}$/, 'Use a hex color like #172033'),
    accentColor: z
      .string()
      .regex(/^#[0-9A-Fa-f]{6}$/, 'Use a hex color like #C5A46D'),
  })
  .strict();

/** @see brandingSettingsSchema */
export type BrandingSettings = z.infer<typeof brandingSettingsSchema>;

export const DEFAULT_BRANDING: BrandingSettings = {
  primaryColor: '#0F6A5A',
  secondaryColor: '#172033',
  accentColor: '#C5A46D',
};

/** Locale preferences stored under restaurant.settings.locales. */
export const localeSettingsSchema = z
  .object({
    enabledLocales: z
      .array(z.enum(['ar', 'en']))
      .min(1)
      .max(2)
      .refine((locales) => new Set(locales).size === locales.length, {
        message: 'Locales must be unique',
      }),
  })
  .strict();

/** @see localeSettingsSchema */
export type LocaleSettings = z.infer<typeof localeSettingsSchema>;

export const updateBrandingSchema = brandingSettingsSchema;

/** @see updateBrandingSchema */
export type UpdateBrandingInput = z.infer<typeof updateBrandingSchema>;

export const updateLocaleSettingsSchema = z
  .object({
    defaultLocale: z.enum(['ar', 'en']),
    enabledLocales: z
      .array(z.enum(['ar', 'en']))
      .min(1)
      .max(2)
      .refine((locales) => new Set(locales).size === locales.length, {
        message: 'Locales must be unique',
      }),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (!value.enabledLocales.includes(value.defaultLocale)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'defaultLocale must be one of enabledLocales',
        path: ['defaultLocale'],
      });
    }
  });

/** @see updateLocaleSettingsSchema */
export type UpdateLocaleSettingsInput = z.infer<typeof updateLocaleSettingsSchema>;

export const attachRestaurantMediaSchema = z
  .object({
    mediaAssetId: z.string().uuid(),
  })
  .strict();

/** @see attachRestaurantMediaSchema */
export type AttachRestaurantMediaInput = z.infer<typeof attachRestaurantMediaSchema>;

export const dashboardOverviewSchema = z
  .object({
    restaurantId: z.string().uuid(),
    restaurantName: z.object({ ar: z.string(), en: z.string() }).strict(),
    slug: z.string(),
    isActive: z.boolean(),
    defaultLocale: z.enum(['ar', 'en']),
    enabledLocales: z.array(z.enum(['ar', 'en'])),
    branding: brandingSettingsSchema,
    logoUrl: z.string().url().nullable(),
    coverUrl: z.string().url().nullable(),
    memberCount: z.number().int().nonnegative(),
    mediaCount: z.number().int().nonnegative(),
    productCount: z.number().int().nonnegative(),
    orderCount: z.number().int().nonnegative(),
    viewerMemberRole: memberRoleSchema.nullable(),
  })
  .strict();

/** @see dashboardOverviewSchema */
export type DashboardOverviewDto = z.infer<typeof dashboardOverviewSchema>;
