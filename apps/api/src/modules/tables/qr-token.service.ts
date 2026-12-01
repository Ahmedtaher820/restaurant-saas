import {
  BadRequestException,
  GoneException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { QrTokenStatus } from '@restaurant-saas/prisma';
import type {
  QrTokenMetaDto,
  QrTokenMintDto,
  QrValidateResponse,
} from '@restaurant-saas/shared';
import QRCode from 'qrcode';

import { generateOpaqueToken, hashQrToken } from '../../common/utils/crypto.util';
import { loadEnv } from '../../config/env';
import { PrismaService } from '../../prisma/prisma.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { toQrTokenMetaDto } from './tables.mapper';

/**
 * Cryptographically secure QR minting, rotation, revocation, and validation.
 */
@Injectable()
export class QrTokenService {
  private readonly env = loadEnv();

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Mints a new ACTIVE QR token for a restaurant-owned table.
   * Returns the raw token once; only the HMAC hash is persisted.
   */
  async mintForTable(
    restaurantId: string,
    tableId: string,
    actor: AuthenticatedUser,
    options?: { rotatedFromId?: string; markPrevious?: 'ROTATED' | 'REVOKED' },
  ): Promise<QrTokenMintDto> {
    const table = await this.prisma.diningTable.findFirst({
      where: { id: tableId, restaurantId, deletedAt: null },
    });
    if (!table) {
      throw new NotFoundException({
        code: 'TABLE_NOT_FOUND',
        message: 'Table not found for this restaurant',
      });
    }
    if (!table.isActive) {
      throw new BadRequestException({
        code: 'TABLE_INACTIVE',
        message: 'Cannot mint a QR token for an inactive table',
      });
    }

    const rawToken = generateOpaqueToken(32);
    const tokenHash = hashQrToken(rawToken, this.env.QR_PEPPER);
    const expiresAt = this.env.QR_TOKEN_TTL_DAYS
      ? new Date(Date.now() + this.env.QR_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000)
      : null;

    const created = await this.prisma.$transaction(async (tx) => {
      if (options?.markPrevious) {
        await tx.qrToken.updateMany({
          where: {
            restaurantId,
            tableId,
            status: QrTokenStatus.ACTIVE,
          },
          data: { status: options.markPrevious },
        });
      }

      const row = await tx.qrToken.create({
        data: {
          restaurantId,
          tableId,
          tokenHash,
          status: QrTokenStatus.ACTIVE,
          expiresAt,
          rotatedFromId: options?.rotatedFromId,
          createdById: actor.id,
        },
      });

      await tx.auditLog.create({
        data: {
          actorUserId: actor.id,
          restaurantId,
          action: options?.markPrevious === 'REVOKED' ? 'QR_REGENERATE' : 'QR_MINT',
          resourceType: 'qr_token',
          resourceId: row.id,
          meta: {
            tableId,
            previous: options?.markPrevious ?? null,
          },
        },
      });

      return row;
    });

    return this.toMintDto(created.id, rawToken, expiresAt);
  }

  /**
   * Regenerates the active QR for a table (previous becomes ROTATED).
   */
  async regenerate(
    restaurantId: string,
    tableId: string,
    actor: AuthenticatedUser,
  ): Promise<QrTokenMintDto> {
    const active = await this.prisma.qrToken.findFirst({
      where: { restaurantId, tableId, status: QrTokenStatus.ACTIVE },
      orderBy: { createdAt: 'desc' },
    });
    return this.mintForTable(restaurantId, tableId, actor, {
      rotatedFromId: active?.id,
      markPrevious: 'ROTATED',
    });
  }

  /**
   * Revokes the active QR token for a table without minting a replacement.
   */
  async revokeActive(
    restaurantId: string,
    tableId: string,
    actor: AuthenticatedUser,
  ): Promise<QrTokenMetaDto | null> {
    const active = await this.prisma.qrToken.findFirst({
      where: { restaurantId, tableId, status: QrTokenStatus.ACTIVE },
      orderBy: { createdAt: 'desc' },
    });
    if (!active) {
      return null;
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.qrToken.update({
        where: { id: active.id },
        data: { status: QrTokenStatus.REVOKED },
      });
      await tx.auditLog.create({
        data: {
          actorUserId: actor.id,
          restaurantId,
          action: 'QR_REVOKE',
          resourceType: 'qr_token',
          resourceId: row.id,
          meta: { tableId },
        },
      });
      return row;
    });

    return toQrTokenMetaDto(updated);
  }

  /**
   * Lists QR metadata for a table (no secrets).
   */
  async listForTable(restaurantId: string, tableId: string): Promise<QrTokenMetaDto[]> {
    const table = await this.prisma.diningTable.findFirst({
      where: { id: tableId, restaurantId, deletedAt: null },
      select: { id: true },
    });
    if (!table) {
      throw new NotFoundException({
        code: 'TABLE_NOT_FOUND',
        message: 'Table not found for this restaurant',
      });
    }

    const rows = await this.prisma.qrToken.findMany({
      where: { restaurantId, tableId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return rows.map(toQrTokenMetaDto);
  }

  /**
   * Validates a raw QR token and resolves the bound restaurant + table.
   * Never trusts client-supplied restaurantId/tableId.
   */
  async validate(rawToken: string): Promise<QrValidateResponse> {
    const tokenHash = hashQrToken(rawToken, this.env.QR_PEPPER);
    const row = await this.prisma.qrToken.findUnique({
      where: { tokenHash },
      include: {
        restaurant: {
          select: {
            id: true,
            slug: true,
            nameI18n: true,
            defaultLocale: true,
            currency: true,
            isActive: true,
            deletedAt: true,
          },
        },
        table: {
          select: {
            id: true,
            code: true,
            isActive: true,
            deletedAt: true,
            restaurantId: true,
          },
        },
      },
    });

    if (!row) {
      throw new UnauthorizedException({
        code: 'QR_INVALID',
        message: 'QR token is invalid',
      });
    }

    if (row.status === QrTokenStatus.REVOKED) {
      throw new GoneException({
        code: 'QR_REVOKED',
        message: 'QR token has been revoked',
      });
    }
    if (row.status === QrTokenStatus.ROTATED) {
      throw new GoneException({
        code: 'QR_ROTATED',
        message: 'QR token has been rotated',
      });
    }
    if (row.status === QrTokenStatus.EXPIRED) {
      throw new GoneException({
        code: 'QR_EXPIRED',
        message: 'QR token has expired',
      });
    }

    if (row.expiresAt && row.expiresAt.getTime() <= Date.now()) {
      await this.prisma.qrToken.update({
        where: { id: row.id },
        data: { status: QrTokenStatus.EXPIRED },
      });
      throw new GoneException({
        code: 'QR_EXPIRED',
        message: 'QR token has expired',
      });
    }

    if (
      row.restaurant.deletedAt ||
      !row.restaurant.isActive ||
      row.table.deletedAt ||
      !row.table.isActive
    ) {
      throw new GoneException({
        code: 'QR_CONTEXT_INACTIVE',
        message: 'Restaurant or table is inactive',
      });
    }

    // Defense in depth: restaurant-table relationship must match token binding.
    if (
      row.table.restaurantId !== row.restaurantId ||
      row.table.id !== row.tableId
    ) {
      throw new UnauthorizedException({
        code: 'QR_BINDING_INVALID',
        message: 'QR token restaurant-table binding is invalid',
      });
    }

    await this.prisma.qrToken.update({
      where: { id: row.id },
      data: {
        lastUsedAt: new Date(),
        useCount: { increment: 1 },
      },
    });

    return {
      restaurantId: row.restaurant.id,
      restaurantSlug: row.restaurant.slug,
      restaurantName: row.restaurant.nameI18n as QrValidateResponse['restaurantName'],
      tableId: row.table.id,
      tableCode: row.table.code,
      qrTokenId: row.id,
      defaultLocale: row.restaurant.defaultLocale as 'ar' | 'en',
      currency: row.restaurant.currency,
    };
  }

  private async toMintDto(
    qrTokenId: string,
    rawToken: string,
    expiresAt: Date | null,
  ): Promise<QrTokenMintDto> {
    const locale = this.env.QR_DEFAULT_LOCALE;
    const publicPath = `/${locale}/q/${rawToken}`;
    const publicUrl = `${this.env.PUBLIC_APP_URL.replace(/\/$/, '')}${publicPath}`;
    const qrPngDataUrl = await QRCode.toDataURL(publicUrl, {
      errorCorrectionLevel: 'M',
      margin: 1,
      width: 512,
      type: 'image/png',
    });

    return {
      qrTokenId,
      rawToken,
      publicPath,
      publicUrl,
      status: 'ACTIVE',
      expiresAt: expiresAt?.toISOString() ?? null,
      qrPngDataUrl,
    };
  }
}
