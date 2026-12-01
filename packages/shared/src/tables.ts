import { z } from 'zod';

import { i18nNameSchema } from './tenant';

/**
 * QR token lifecycle statuses (mirrors Prisma `QrTokenStatus`).
 */
export const QrTokenStatus = {
  ACTIVE: 'ACTIVE',
  ROTATED: 'ROTATED',
  REVOKED: 'REVOKED',
  EXPIRED: 'EXPIRED',
} as const;

/** @see QrTokenStatus */
export type QrTokenStatus = (typeof QrTokenStatus)[keyof typeof QrTokenStatus];

export const qrTokenStatusSchema = z.nativeEnum(QrTokenStatus);

export const diningTableSchema = z
  .object({
    id: z.string().uuid(),
    restaurantId: z.string().uuid(),
    code: z.string().min(1).max(32),
    nameI18n: i18nNameSchema.nullable(),
    seats: z.number().int().positive().nullable(),
    isActive: z.boolean(),
    activeQrStatus: qrTokenStatusSchema.nullable(),
    activeQrId: z.string().uuid().nullable(),
    createdAt: z.string(),
    updatedAt: z.string(),
  })
  .strict();

/** @see diningTableSchema */
export type DiningTableDto = z.infer<typeof diningTableSchema>;

export const createDiningTableSchema = z
  .object({
    code: z
      .string()
      .min(1)
      .max(32)
      .regex(/^[A-Za-z0-9][A-Za-z0-9_-]*$/, 'Table code must be alphanumeric'),
    nameI18n: i18nNameSchema.optional(),
    seats: z.number().int().positive().max(100).optional(),
    isActive: z.boolean().optional(),
  })
  .strict();

/** @see createDiningTableSchema */
export type CreateDiningTableInput = z.infer<typeof createDiningTableSchema>;

export const updateDiningTableSchema = z
  .object({
    code: z
      .string()
      .min(1)
      .max(32)
      .regex(/^[A-Za-z0-9][A-Za-z0-9_-]*$/, 'Table code must be alphanumeric')
      .optional(),
    nameI18n: i18nNameSchema.nullable().optional(),
    seats: z.number().int().positive().max(100).nullable().optional(),
    isActive: z.boolean().optional(),
  })
  .strict();

/** @see updateDiningTableSchema */
export type UpdateDiningTableInput = z.infer<typeof updateDiningTableSchema>;

export const qrTokenMintSchema = z
  .object({
    qrTokenId: z.string().uuid(),
    /** Raw opaque token — returned once at mint/regenerate; never stored. */
    rawToken: z.string().min(32),
    publicPath: z.string().min(1),
    publicUrl: z.string().url(),
    status: z.literal(QrTokenStatus.ACTIVE),
    expiresAt: z.string().nullable(),
    qrPngDataUrl: z.string().startsWith('data:image/png;base64,'),
  })
  .strict();

/** @see qrTokenMintSchema */
export type QrTokenMintDto = z.infer<typeof qrTokenMintSchema>;

export const diningTableWithQrSchema = z
  .object({
    table: diningTableSchema,
    qr: qrTokenMintSchema,
  })
  .strict();

/** @see diningTableWithQrSchema */
export type DiningTableWithQrDto = z.infer<typeof diningTableWithQrSchema>;

export const qrValidateRequestSchema = z
  .object({
    token: z.string().min(16).max(256),
  })
  .strict();

/** @see qrValidateRequestSchema */
export type QrValidateRequest = z.infer<typeof qrValidateRequestSchema>;

export const qrValidateResponseSchema = z
  .object({
    restaurantId: z.string().uuid(),
    restaurantSlug: z.string(),
    restaurantName: i18nNameSchema,
    tableId: z.string().uuid(),
    tableCode: z.string(),
    qrTokenId: z.string().uuid(),
    defaultLocale: z.enum(['ar', 'en']),
    currency: z.string().length(3),
  })
  .strict();

/** @see qrValidateResponseSchema */
export type QrValidateResponse = z.infer<typeof qrValidateResponseSchema>;

export const qrTokenMetaSchema = z
  .object({
    id: z.string().uuid(),
    tableId: z.string().uuid(),
    status: qrTokenStatusSchema,
    expiresAt: z.string().nullable(),
    lastUsedAt: z.string().nullable(),
    useCount: z.number().int().nonnegative(),
    createdAt: z.string(),
  })
  .strict();

/** @see qrTokenMetaSchema */
export type QrTokenMetaDto = z.infer<typeof qrTokenMetaSchema>;
