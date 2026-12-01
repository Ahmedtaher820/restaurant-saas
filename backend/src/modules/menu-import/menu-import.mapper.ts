import type {
  MenuImport,
  MenuImportDraftCategory,
  MenuImportDraftProduct,
  MenuImportSourceFile,
  MediaAsset,
} from '@restaurant-saas/prisma';
import {
  MenuImportDraftStatus,
  MenuImportImageStatus,
  MenuImportStatus,
  menuImportOptionsSchema,
  menuImportProgressSchema,
  type MenuImportDto,
} from '@restaurant-saas/shared';

type ImportRow = MenuImport & {
  sourceFiles: Array<MenuImportSourceFile & { mediaAsset: MediaAsset }>;
  draftCategories: MenuImportDraftCategory[];
  draftProducts: Array<MenuImportDraftProduct & { croppedImageAsset: MediaAsset | null }>;
};

/**
 * Maps a Prisma import aggregate to the shared DTO.
 */
export function toMenuImportDto(row: ImportRow): MenuImportDto {
  const options = menuImportOptionsSchema.parse(row.options ?? {});
  const progress = menuImportProgressSchema.parse({
    filesTotal: 0,
    filesDone: 0,
    filesFailed: 0,
    pagesTotal: 0,
    pagesDone: 0,
    pagesFailed: 0,
    jobsPending: 0,
    jobsFailed: 0,
    ...(typeof row.progress === 'object' && row.progress && !Array.isArray(row.progress)
      ? (row.progress as Record<string, number>)
      : {}),
  });

  return {
    id: row.id,
    restaurantId: row.restaurantId,
    status: row.status as keyof typeof MenuImportStatus,
    options,
    progress,
    errorSummary: row.errorSummary,
    publishedAt: row.publishedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    files: row.sourceFiles.map((file) => ({
      id: file.id,
      fileName: file.fileName,
      mimeType: file.mimeType,
      byteSize: file.byteSize,
      pageCount: file.pageCount,
      status: file.status,
      errorCode: file.errorCode,
      errorMessage: file.errorMessage,
      mediaAssetId: file.mediaAssetId,
      publicUrl: file.mediaAsset.publicUrl,
    })),
    draftCategories: row.draftCategories.map((category) => ({
      id: category.id,
      nameI18n: category.nameI18n as MenuImportDto['draftCategories'][number]['nameI18n'],
      descriptionI18n:
        (category.descriptionI18n as MenuImportDto['draftCategories'][number]['descriptionI18n']) ??
        null,
      nameConfidence: category.nameConfidence,
      descriptionConfidence: category.descriptionConfidence,
      sortOrder: category.sortOrder,
      fingerprint: category.fingerprint,
      status: category.status as keyof typeof MenuImportDraftStatus,
      publishedCategoryId: category.publishedCategoryId,
    })),
    draftProducts: row.draftProducts.map((product) => {
      const nameI18n = product.nameI18n as MenuImportDto['draftProducts'][number]['nameI18n'];
      const incomplete =
        !nameI18n.ar?.trim() ||
        !nameI18n.en?.trim() ||
        product.priceMinor === null ||
        product.priceMinor === undefined;
      return {
        id: product.id,
        draftCategoryId: product.draftCategoryId,
        nameI18n,
        descriptionI18n:
          (product.descriptionI18n as MenuImportDto['draftProducts'][number]['descriptionI18n']) ??
          null,
        priceMinor: product.priceMinor,
        currency: product.currency,
        sizeLabel: product.sizeLabel,
        variants: (product.variants as Record<string, unknown>[] | null) ?? null,
        addOns: (product.addOns as Record<string, unknown>[] | null) ?? null,
        extras: (product.extras as Record<string, unknown>[] | null) ?? null,
        isCombo: product.isCombo,
        fieldConfidences:
          (product.fieldConfidences as Record<string, number>) ?? {},
        fingerprint: product.fingerprint,
        duplicateOfId: product.duplicateOfId,
        croppedImageUrl: product.croppedImageAsset?.publicUrl ?? null,
        imageAssociationConfidence: product.imageAssociationConfidence,
        imageStatus: product.imageStatus as keyof typeof MenuImportImageStatus,
        status: product.status as keyof typeof MenuImportDraftStatus,
        publishedProductId: product.publishedProductId,
        incomplete,
      };
    }),
  };
}
