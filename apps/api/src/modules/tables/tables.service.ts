import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, QrTokenStatus } from '@restaurant-saas/prisma';
import type {
  CreateDiningTableInput,
  DiningTableDto,
  DiningTableWithQrDto,
  UpdateDiningTableInput,
} from '@restaurant-saas/shared';

import { PrismaService } from '../../prisma/prisma.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { QrTokenService } from './qr-token.service';
import { toDiningTableDto } from './tables.mapper';

const tableInclude = {
  qrTokens: {
    where: { status: QrTokenStatus.ACTIVE },
    select: { id: true, status: true },
    take: 1,
    orderBy: { createdAt: 'desc' as const },
  },
};

/**
 * Tenant-scoped dining table management with QR minting.
 */
@Injectable()
export class TablesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly qrTokens: QrTokenService,
  ) {}

  /**
   * Lists non-deleted tables for the restaurant.
   */
  async listTables(restaurantId: string): Promise<DiningTableDto[]> {
    const rows = await this.prisma.diningTable.findMany({
      where: { restaurantId, deletedAt: null },
      include: tableInclude,
      orderBy: [{ code: 'asc' }],
    });
    return rows.map(toDiningTableDto);
  }

  /**
   * Creates a table and mints its first cryptographically secure QR token.
   */
  async createTable(
    restaurantId: string,
    input: CreateDiningTableInput,
    actor: AuthenticatedUser,
  ): Promise<DiningTableWithQrDto> {
    const code = input.code.trim();
    const existing = await this.prisma.diningTable.findFirst({
      where: { restaurantId, code, deletedAt: null },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException({
        code: 'TABLE_CODE_TAKEN',
        message: 'Table code already exists for this restaurant',
      });
    }

    const table = await this.prisma.$transaction(async (tx) => {
      const row = await tx.diningTable.create({
        data: {
          restaurantId,
          code,
          nameI18n: input.nameI18n ?? undefined,
          seats: input.seats,
          isActive: input.isActive ?? true,
        },
      });
      await tx.auditLog.create({
        data: {
          actorUserId: actor.id,
          restaurantId,
          action: 'TABLE_CREATE',
          resourceType: 'dining_table',
          resourceId: row.id,
          meta: { code },
        },
      });
      return row;
    });

    const qr = await this.qrTokens.mintForTable(restaurantId, table.id, actor);
    const hydrated = await this.requireTable(restaurantId, table.id);
    return { table: toDiningTableDto(hydrated), qr };
  }

  /**
   * Updates a table after verifying restaurant ownership.
   */
  async updateTable(
    restaurantId: string,
    tableId: string,
    input: UpdateDiningTableInput,
    actor: AuthenticatedUser,
  ): Promise<DiningTableDto> {
    await this.requireTable(restaurantId, tableId);

    if (input.code) {
      const clash = await this.prisma.diningTable.findFirst({
        where: {
          restaurantId,
          code: input.code.trim(),
          deletedAt: null,
          NOT: { id: tableId },
        },
        select: { id: true },
      });
      if (clash) {
        throw new ConflictException({
          code: 'TABLE_CODE_TAKEN',
          message: 'Table code already exists for this restaurant',
        });
      }
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const data: Prisma.DiningTableUpdateInput = {
        isActive: input.isActive,
        seats: input.seats === null ? null : input.seats,
      };
      if (input.code !== undefined) {
        data.code = input.code.trim();
      }
      if (input.nameI18n !== undefined) {
        data.nameI18n = input.nameI18n === null ? Prisma.DbNull : input.nameI18n;
      }

      const row = await tx.diningTable.update({
        where: { id: tableId },
        data,
        include: tableInclude,
      });

      if (input.isActive === false) {
        await tx.qrToken.updateMany({
          where: { restaurantId, tableId, status: QrTokenStatus.ACTIVE },
          data: { status: QrTokenStatus.REVOKED },
        });
      }

      await tx.auditLog.create({
        data: {
          actorUserId: actor.id,
          restaurantId,
          action: 'TABLE_UPDATE',
          resourceType: 'dining_table',
          resourceId: tableId,
          meta: { fields: Object.keys(input) },
        },
      });

      return row;
    });

    return toDiningTableDto(updated);
  }

  /**
   * Soft-deletes a table and revokes active QR tokens.
   */
  async deleteTable(
    restaurantId: string,
    tableId: string,
    actor: AuthenticatedUser,
  ): Promise<void> {
    await this.requireTable(restaurantId, tableId);
    await this.prisma.$transaction(async (tx) => {
      await tx.diningTable.update({
        where: { id: tableId },
        data: { deletedAt: new Date(), isActive: false },
      });
      await tx.qrToken.updateMany({
        where: { restaurantId, tableId, status: QrTokenStatus.ACTIVE },
        data: { status: QrTokenStatus.REVOKED },
      });
      await tx.auditLog.create({
        data: {
          actorUserId: actor.id,
          restaurantId,
          action: 'TABLE_SOFT_DELETE',
          resourceType: 'dining_table',
          resourceId: tableId,
          meta: {},
        },
      });
    });
  }

  private async requireTable(restaurantId: string, tableId: string) {
    const row = await this.prisma.diningTable.findFirst({
      where: { id: tableId, restaurantId, deletedAt: null },
      include: tableInclude,
    });
    if (!row) {
      throw new NotFoundException({
        code: 'TABLE_NOT_FOUND',
        message: 'Table not found for this restaurant',
      });
    }
    return row;
  }
}
