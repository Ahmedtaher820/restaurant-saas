import { z } from 'zod';

import { i18nNameSchema } from './tenant';

export const MenuImportStatus = {
  OPEN: 'OPEN',
  QUEUED: 'QUEUED',
  PROCESSING: 'PROCESSING',
  NEEDS_REVIEW: 'NEEDS_REVIEW',
  PARTIAL_FAILED: 'PARTIAL_FAILED',
  FAILED: 'FAILED',
  PUBLISHED: 'PUBLISHED',
  CANCELLED: 'CANCELLED',
} as const;

export type MenuImportStatus = (typeof MenuImportStatus)[keyof typeof MenuImportStatus];

export const MenuImportDraftStatus = {
  DRAFT: 'DRAFT',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
  PUBLISHED: 'PUBLISHED',
  SKIPPED_DUPLICATE: 'SKIPPED_DUPLICATE',
} as const;

export type MenuImportDraftStatus =
  (typeof MenuImportDraftStatus)[keyof typeof MenuImportDraftStatus];

export const MenuImportImageStatus = {
  NONE: 'NONE',
  CANDIDATE: 'CANDIDATE',
  CONFIRMED: 'CONFIRMED',
  REJECTED_DECORATIVE: 'REJECTED_DECORATIVE',
  REJECTED_AMBIGUOUS: 'REJECTED_AMBIGUOUS',
} as const;

export type MenuImportImageStatus =
  (typeof MenuImportImageStatus)[keyof typeof MenuImportImageStatus];

export const menuImportOptionsSchema = z
  .object({
    translateMissing: z.boolean().default(true),
    detectProductImages: z.boolean().default(true),
    /**
     * When set, every extracted product is assigned to this category name
     * (AR/EN same label) — use when photographing one menu section at a time.
     */
    forcedCategoryName: z.string().trim().min(1).max(120).optional(),
  })
  .strict();

export type MenuImportOptions = z.infer<typeof menuImportOptionsSchema>;

export const createMenuImportSchema = z
  .object({
    options: menuImportOptionsSchema.optional(),
  })
  .strict();

export type CreateMenuImportInput = z.infer<typeof createMenuImportSchema>;

/** MIME types allowed for menu import source uploads. */
export const menuImportSourceMimeSchema = z.enum([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
]);

export type MenuImportSourceMime = z.infer<typeof menuImportSourceMimeSchema>;

export const menuImportPresignSchema = z
  .object({
    mimeType: menuImportSourceMimeSchema,
    byteSize: z.number().int().positive().max(20 * 1024 * 1024),
    fileName: z.string().min(1).max(200),
  })
  .strict();

export type MenuImportPresignInput = z.infer<typeof menuImportPresignSchema>;

export const menuImportConfirmFileSchema = z
  .object({
    objectKey: z.string().min(1).max(512),
    mimeType: menuImportSourceMimeSchema,
    byteSize: z.number().int().positive().max(20 * 1024 * 1024),
    fileName: z.string().min(1).max(200),
    contentHash: z.string().min(32).max(128),
  })
  .strict();

export type MenuImportConfirmFileInput = z.infer<typeof menuImportConfirmFileSchema>;

export const confidenceSchema = z.number().min(0).max(1);

export const extractedFieldSchema = z
  .object({
    value: z.string().nullable(),
    confidence: confidenceSchema.nullable(),
  })
  .strict();

export const menuExtractionProductSchema = z
  .object({
    categoryName: z
      .object({
        ar: z.string().nullable(),
        en: z.string().nullable(),
        confidence: confidenceSchema.nullable(),
      })
      .strict(),
    name: z
      .object({
        ar: z.string().nullable(),
        en: z.string().nullable(),
        confidence: confidenceSchema.nullable(),
      })
      .strict(),
    description: z
      .object({
        ar: z.string().nullable(),
        en: z.string().nullable(),
        confidence: confidenceSchema.nullable(),
      })
      .strict()
      .optional(),
    priceMinor: z.number().int().nonnegative().nullable(),
    currency: z.string().length(3).nullable(),
    priceConfidence: confidenceSchema.nullable(),
    sizeLabel: z.string().nullable().optional(),
    variants: z.array(z.record(z.unknown())).nullable().optional(),
    addOns: z.array(z.record(z.unknown())).nullable().optional(),
    extras: z.array(z.record(z.unknown())).nullable().optional(),
    isCombo: z.boolean().optional(),
    imageRegion: z
      .object({
        x: z.number().min(0).max(1),
        y: z.number().min(0).max(1),
        width: z.number().min(0).max(1),
        height: z.number().min(0).max(1),
        kind: z.enum(['product_photo', 'decorative', 'collage', 'ambiguous']),
        confidence: confidenceSchema,
        associatedProductName: z.string().nullable().optional(),
      })
      .strict()
      .nullable()
      .optional(),
  })
  .strict();

export type MenuExtractionProduct = z.infer<typeof menuExtractionProductSchema>;

export const menuExtractionResultSchema = z
  .object({
    products: z.array(menuExtractionProductSchema),
    notes: z.array(z.string()).default([]),
    provider: z.string(),
    model: z.string().optional(),
  })
  .strict();

export type MenuExtractionResult = z.infer<typeof menuExtractionResultSchema>;

export const updateDraftProductSchema = z
  .object({
    nameI18n: i18nNameSchema.optional(),
    descriptionI18n: i18nNameSchema.nullable().optional(),
    priceMinor: z.number().int().nonnegative().nullable().optional(),
    currency: z.string().length(3).nullable().optional(),
    sizeLabel: z.string().max(80).nullable().optional(),
    variants: z.array(z.record(z.unknown())).nullable().optional(),
    addOns: z.array(z.record(z.unknown())).nullable().optional(),
    extras: z.array(z.record(z.unknown())).nullable().optional(),
    isCombo: z.boolean().optional(),
    draftCategoryId: z.string().uuid().nullable().optional(),
    status: z
      .enum([
        MenuImportDraftStatus.DRAFT,
        MenuImportDraftStatus.APPROVED,
        MenuImportDraftStatus.REJECTED,
      ])
      .optional(),
    imageStatus: z
      .enum([
        MenuImportImageStatus.NONE,
        MenuImportImageStatus.CANDIDATE,
        MenuImportImageStatus.CONFIRMED,
        MenuImportImageStatus.REJECTED_DECORATIVE,
        MenuImportImageStatus.REJECTED_AMBIGUOUS,
      ])
      .optional(),
  })
  .strict();

export type UpdateDraftProductInput = z.infer<typeof updateDraftProductSchema>;

export const updateDraftCategorySchema = z
  .object({
    nameI18n: i18nNameSchema.optional(),
    descriptionI18n: i18nNameSchema.nullable().optional(),
    status: z
      .enum([
        MenuImportDraftStatus.DRAFT,
        MenuImportDraftStatus.APPROVED,
        MenuImportDraftStatus.REJECTED,
      ])
      .optional(),
  })
  .strict();

export type UpdateDraftCategoryInput = z.infer<typeof updateDraftCategorySchema>;

export const publishMenuImportSchema = z
  .object({
    /** When true, only APPROVED drafts are published. Default true. */
    approvedOnly: z.boolean().optional().default(true),
    /** Published products start unavailable until staff toggles them. */
    publishAsUnavailable: z.boolean().optional().default(true),
  })
  .strict();

export type PublishMenuImportInput = z.input<typeof publishMenuImportSchema>;

export const menuImportProgressSchema = z
  .object({
    filesTotal: z.number().int().nonnegative().default(0),
    filesDone: z.number().int().nonnegative().default(0),
    filesFailed: z.number().int().nonnegative().default(0),
    pagesTotal: z.number().int().nonnegative().default(0),
    pagesDone: z.number().int().nonnegative().default(0),
    pagesFailed: z.number().int().nonnegative().default(0),
    jobsPending: z.number().int().nonnegative().default(0),
    jobsFailed: z.number().int().nonnegative().default(0),
  })
  .strict();

export const menuImportDraftCategoryDtoSchema = z
  .object({
    id: z.string().uuid(),
    nameI18n: i18nNameSchema,
    descriptionI18n: i18nNameSchema.nullable(),
    nameConfidence: confidenceSchema.nullable(),
    descriptionConfidence: confidenceSchema.nullable(),
    sortOrder: z.number().int(),
    fingerprint: z.string(),
    status: z.nativeEnum(MenuImportDraftStatus),
    publishedCategoryId: z.string().uuid().nullable(),
  })
  .strict();

export const menuImportDraftProductDtoSchema = z
  .object({
    id: z.string().uuid(),
    draftCategoryId: z.string().uuid().nullable(),
    nameI18n: i18nNameSchema,
    descriptionI18n: i18nNameSchema.nullable(),
    priceMinor: z.number().int().nonnegative().nullable(),
    currency: z.string().length(3).nullable(),
    sizeLabel: z.string().nullable(),
    variants: z.array(z.record(z.unknown())).nullable(),
    addOns: z.array(z.record(z.unknown())).nullable(),
    extras: z.array(z.record(z.unknown())).nullable(),
    isCombo: z.boolean(),
    fieldConfidences: z.record(z.number()),
    fingerprint: z.string(),
    duplicateOfId: z.string().uuid().nullable(),
    croppedImageUrl: z.string().url().nullable(),
    imageAssociationConfidence: confidenceSchema.nullable(),
    imageStatus: z.nativeEnum(MenuImportImageStatus),
    status: z.nativeEnum(MenuImportDraftStatus),
    publishedProductId: z.string().uuid().nullable(),
    incomplete: z.boolean(),
  })
  .strict();

export const menuImportSourceFileDtoSchema = z
  .object({
    id: z.string().uuid(),
    fileName: z.string(),
    mimeType: z.string(),
    byteSize: z.number().int(),
    pageCount: z.number().int(),
    status: z.string(),
    errorCode: z.string().nullable(),
    errorMessage: z.string().nullable(),
    mediaAssetId: z.string().uuid(),
    publicUrl: z.string().url(),
  })
  .strict();

export const menuImportDtoSchema = z
  .object({
    id: z.string().uuid(),
    restaurantId: z.string().uuid(),
    status: z.nativeEnum(MenuImportStatus),
    options: menuImportOptionsSchema,
    progress: menuImportProgressSchema,
    errorSummary: z.string().nullable(),
    publishedAt: z.string().nullable(),
    createdAt: z.string(),
    updatedAt: z.string(),
    files: z.array(menuImportSourceFileDtoSchema),
    draftCategories: z.array(menuImportDraftCategoryDtoSchema),
    draftProducts: z.array(menuImportDraftProductDtoSchema),
  })
  .strict();

export type MenuImportDto = z.infer<typeof menuImportDtoSchema>;
