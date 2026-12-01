import type { DiningTable, QrToken } from '@restaurant-saas/prisma';
import type {
  DiningTableDto,
  QrTokenMetaDto,
  QrTokenStatus,
} from '@restaurant-saas/shared';

type TableRow = DiningTable & {
  qrTokens?: Array<Pick<QrToken, 'id' | 'status'>>;
};

/**
 * Maps a dining table (+ optional active QR meta) to the public DTO.
 */
export function toDiningTableDto(row: TableRow): DiningTableDto {
  const active = row.qrTokens?.find((token) => token.status === 'ACTIVE') ?? null;
  return {
    id: row.id,
    restaurantId: row.restaurantId,
    code: row.code,
    nameI18n: (row.nameI18n as DiningTableDto['nameI18n']) ?? null,
    seats: row.seats,
    isActive: row.isActive,
    activeQrId: active?.id ?? null,
    activeQrStatus: (active?.status as QrTokenStatus | undefined) ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/**
 * Maps QR token metadata without exposing the secret.
 */
export function toQrTokenMetaDto(row: QrToken): QrTokenMetaDto {
  return {
    id: row.id,
    tableId: row.tableId,
    status: row.status as QrTokenStatus,
    expiresAt: row.expiresAt?.toISOString() ?? null,
    lastUsedAt: row.lastUsedAt?.toISOString() ?? null,
    useCount: row.useCount,
    createdAt: row.createdAt.toISOString(),
  };
}
