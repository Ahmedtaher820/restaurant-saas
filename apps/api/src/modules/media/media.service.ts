import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  MediaAssetDto,
  MediaConfirmRequest,
  MediaPresignRequest,
  MediaPresignResponse,
} from '@restaurant-saas/shared';

import { PrismaService } from '../../prisma/prisma.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { MediaStorageService } from './media-storage.service';
import { toMediaAssetDto } from './media.mapper';

/**
 * Tenant-scoped media lifecycle: presign → upload → confirm.
 */
@Injectable()
export class MediaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: MediaStorageService,
  ) {}

  /**
   * Issues an upload target for the active restaurant.
   */
  async presign(
    restaurantId: string,
    input: MediaPresignRequest,
  ): Promise<MediaPresignResponse> {
    return this.storage.createPresign({
      restaurantId,
      purpose: input.purpose,
      mimeType: input.mimeType,
      byteSize: input.byteSize,
      fileName: input.fileName,
    });
  }

  /**
   * Confirms a completed upload and creates the MediaAsset row.
   */
  async confirm(
    restaurantId: string,
    input: MediaConfirmRequest,
    actor: AuthenticatedUser,
  ): Promise<MediaAssetDto> {
    this.storage.assertTenantObjectKey(restaurantId, input.objectKey);

    const existing = await this.prisma.mediaAsset.findUnique({
      where: { objectKey: input.objectKey },
    });
    if (existing) {
      if (existing.restaurantId !== restaurantId) {
        throw new BadRequestException({
          code: 'OBJECT_KEY_TAKEN',
          message: 'Object key already belongs to another restaurant',
        });
      }
      return toMediaAssetDto(existing);
    }

    const created = await this.prisma.mediaAsset.create({
      data: {
        restaurantId,
        objectKey: input.objectKey,
        publicUrl: this.storage.publicUrlForKey(input.objectKey),
        mimeType: input.mimeType,
        byteSize: input.byteSize,
        purpose: input.purpose,
        createdById: actor.id,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        actorUserId: actor.id,
        restaurantId,
        action: 'MEDIA_CONFIRM',
        resourceType: 'media_asset',
        resourceId: created.id,
        meta: { purpose: input.purpose, objectKey: input.objectKey },
      },
    });

    return toMediaAssetDto(created);
  }

  /**
   * Loads a media asset scoped to a restaurant.
   */
  async getForRestaurant(restaurantId: string, mediaAssetId: string) {
    const asset = await this.prisma.mediaAsset.findFirst({
      where: { id: mediaAssetId, restaurantId },
    });
    if (!asset) {
      throw new NotFoundException({
        code: 'MEDIA_NOT_FOUND',
        message: 'Media asset not found for this restaurant',
      });
    }
    return asset;
  }
}
