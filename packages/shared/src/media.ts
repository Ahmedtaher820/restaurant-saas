import { z } from 'zod';

/**
 * Media asset purposes stored in Postgres / R2 object prefixes.
 */
export const MediaPurpose = {
  PRODUCT: 'PRODUCT',
  LOGO: 'LOGO',
  COVER: 'COVER',
  CATEGORY: 'CATEGORY',
  OTHER: 'OTHER',
  MENU_IMPORT_SOURCE: 'MENU_IMPORT_SOURCE',
  MENU_IMPORT_CROP: 'MENU_IMPORT_CROP',
} as const;

/** @see MediaPurpose */
export type MediaPurpose = (typeof MediaPurpose)[keyof typeof MediaPurpose];

export const mediaPurposeSchema = z.nativeEnum(MediaPurpose);

const ALLOWED_IMAGE_MIME = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
] as const;

export const allowedImageMimeSchema = z.enum(ALLOWED_IMAGE_MIME);

/** Standard branding/product image uploads (5MB). */
export const mediaPresignRequestSchema = z
  .object({
    purpose: z.enum([
      MediaPurpose.PRODUCT,
      MediaPurpose.LOGO,
      MediaPurpose.COVER,
      MediaPurpose.CATEGORY,
      MediaPurpose.OTHER,
    ]),
    mimeType: allowedImageMimeSchema,
    byteSize: z.number().int().positive().max(5 * 1024 * 1024),
    fileName: z.string().min(1).max(200).optional(),
  })
  .strict();

/** @see mediaPresignRequestSchema */
export type MediaPresignRequest = z.infer<typeof mediaPresignRequestSchema>;

export const mediaPresignResponseSchema = z
  .object({
    strategy: z.enum(['local', 'r2']),
    uploadUrl: z.string().min(1),
    method: z.enum(['POST', 'PUT']),
    objectKey: z.string().min(1),
    publicUrl: z.string().url(),
    headers: z.record(z.string()).default({}),
    expiresAt: z.string(),
  })
  .strict();

/** @see mediaPresignResponseSchema */
export type MediaPresignResponse = z.infer<typeof mediaPresignResponseSchema>;

/** Confirm an uploaded object and persist a MediaAsset row. */
export const mediaConfirmRequestSchema = z
  .object({
    objectKey: z.string().min(1).max(512),
    purpose: z.enum([
      MediaPurpose.PRODUCT,
      MediaPurpose.LOGO,
      MediaPurpose.COVER,
      MediaPurpose.CATEGORY,
      MediaPurpose.OTHER,
    ]),
    mimeType: allowedImageMimeSchema,
    byteSize: z.number().int().positive().max(5 * 1024 * 1024),
  })
  .strict();

/** @see mediaConfirmRequestSchema */
export type MediaConfirmRequest = z.infer<typeof mediaConfirmRequestSchema>;

export const mediaAssetSchema = z
  .object({
    id: z.string().uuid(),
    restaurantId: z.string().uuid().nullable(),
    objectKey: z.string(),
    publicUrl: z.string().url(),
    mimeType: z.string(),
    byteSize: z.number().int().nonnegative(),
    purpose: mediaPurposeSchema,
    createdAt: z.string(),
  })
  .strict();

/** @see mediaAssetSchema */
export type MediaAssetDto = z.infer<typeof mediaAssetSchema>;
