import { z } from 'zod';

import { UserRole } from './enums';

/**
 * Membership roles inside a restaurant tenant.
 * `OWNER` is the restaurant admin for Phase 3 wording ("RESTAURANT_ADMIN").
 */
export const MemberRole = {
  OWNER: 'OWNER',
  MANAGER: 'MANAGER',
  STAFF: 'STAFF',
} as const;

/** @see MemberRole */
export type MemberRole = (typeof MemberRole)[keyof typeof MemberRole];

export const memberRoleSchema = z.nativeEnum(MemberRole);

export const i18nNameSchema = z
  .object({
    ar: z.string().min(1).max(200),
    en: z.string().min(1).max(200),
  })
  .strict();

export const createRestaurantSchema = z
  .object({
    slug: z
      .string()
      .min(2)
      .max(64)
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug must be lowercase kebab-case'),
    nameI18n: i18nNameSchema,
    descriptionI18n: i18nNameSchema.optional(),
    timezone: z.string().min(1).max(64),
    defaultLocale: z.enum(['ar', 'en']).default('ar'),
    currency: z
      .string()
      .length(3)
      .regex(/^[A-Z]{3}$/),
    owner: z
      .object({
        email: z.string().email().max(320),
        fullName: z.string().min(1).max(200),
        password: z.string().min(8).max(128),
      })
      .strict(),
  })
  .strict();

/** @see createRestaurantSchema */
export type CreateRestaurantInput = z.infer<typeof createRestaurantSchema>;

export const updateRestaurantSchema = z
  .object({
    nameI18n: i18nNameSchema.optional(),
    descriptionI18n: i18nNameSchema.nullable().optional(),
    timezone: z.string().min(1).max(64).optional(),
    defaultLocale: z.enum(['ar', 'en']).optional(),
    currency: z
      .string()
      .length(3)
      .regex(/^[A-Z]{3}$/)
      .optional(),
    isActive: z.boolean().optional(),
    settings: z.record(z.unknown()).optional(),
  })
  .strict();

/** @see updateRestaurantSchema */
export type UpdateRestaurantInput = z.infer<typeof updateRestaurantSchema>;

export const addRestaurantMemberSchema = z
  .object({
    email: z.string().email().max(320),
    fullName: z.string().min(1).max(200),
    password: z.string().min(8).max(128).optional(),
    memberRole: memberRoleSchema.default(MemberRole.STAFF),
  })
  .strict();

/** @see addRestaurantMemberSchema */
export type AddRestaurantMemberInput = z.infer<typeof addRestaurantMemberSchema>;

export const updateRestaurantMemberSchema = z
  .object({
    memberRole: memberRoleSchema,
  })
  .strict();

/** @see updateRestaurantMemberSchema */
export type UpdateRestaurantMemberInput = z.infer<typeof updateRestaurantMemberSchema>;

export const switchRestaurantSchema = z
  .object({
    restaurantId: z.string().uuid(),
  })
  .strict();

/** @see switchRestaurantSchema */
export type SwitchRestaurantInput = z.infer<typeof switchRestaurantSchema>;

export const restaurantSchema = z
  .object({
    id: z.string().uuid(),
    slug: z.string(),
    nameI18n: i18nNameSchema,
    descriptionI18n: i18nNameSchema.nullable(),
    timezone: z.string(),
    defaultLocale: z.enum(['ar', 'en']),
    currency: z.string().length(3),
    isActive: z.boolean(),
    settings: z.record(z.unknown()),
    logoAssetId: z.string().uuid().nullable(),
    coverAssetId: z.string().uuid().nullable(),
    logoUrl: z.string().url().nullable(),
    coverUrl: z.string().url().nullable(),
    createdAt: z.string(),
    updatedAt: z.string(),
  })
  .strict();

/** @see restaurantSchema */
export type RestaurantDto = z.infer<typeof restaurantSchema>;

export const restaurantMemberSchema = z
  .object({
    id: z.string().uuid(),
    restaurantId: z.string().uuid(),
    userId: z.string().uuid(),
    memberRole: memberRoleSchema,
    email: z.string().email(),
    fullName: z.string(),
    userRole: z.nativeEnum(UserRole),
    isActive: z.boolean(),
    createdAt: z.string(),
  })
  .strict();

/** @see restaurantMemberSchema */
export type RestaurantMemberDto = z.infer<typeof restaurantMemberSchema>;

/**
 * Maps platform user roles used for restaurant administrators.
 * Phase brief "RESTAURANT_ADMIN" == `RESTAURANT_OWNER`.
 */
export const RESTAURANT_ADMIN_ROLES = [
  UserRole.RESTAURANT_OWNER,
  UserRole.RESTAURANT_MANAGER,
] as const;

/**
 * Maps membership roles allowed to administer a restaurant tenant.
 */
export const RESTAURANT_ADMIN_MEMBER_ROLES = [MemberRole.OWNER, MemberRole.MANAGER] as const;
