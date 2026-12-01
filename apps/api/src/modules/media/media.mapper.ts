import type { MediaAsset } from '@restaurant-saas/prisma';
import type { MediaAssetDto, MediaPurpose } from '@restaurant-saas/shared';

/**
 * Maps a Prisma media row to the public DTO.
 */
export function toMediaAssetDto(row: MediaAsset): MediaAssetDto {
  return {
    id: row.id,
    restaurantId: row.restaurantId,
    objectKey: row.objectKey,
    publicUrl: row.publicUrl,
    mimeType: row.mimeType,
    byteSize: row.byteSize,
    purpose: row.purpose as MediaPurpose,
    createdAt: row.createdAt.toISOString(),
  };
}
