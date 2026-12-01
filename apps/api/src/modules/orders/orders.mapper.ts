import type { DiningTable, Order, OrderItem } from '@restaurant-saas/prisma';
import type { OrderDto, OrderItemDto, OrderRealtimeEvent } from '@restaurant-saas/shared';

type OrderRow = Order & {
  table: Pick<DiningTable, 'code'>;
  items: OrderItem[];
};

/**
 * Maps a Prisma order aggregate to the shared DTO.
 */
export function toOrderDto(row: OrderRow): OrderDto {
  return {
    id: row.id,
    restaurantId: row.restaurantId,
    tableId: row.tableId,
    tableCode: row.table.code,
    qrTokenId: row.qrTokenId,
    publicCode: row.publicCode,
    trackingToken: row.trackingToken,
    status: row.status,
    customerName: row.customerName,
    notes: row.notes,
    currency: row.currency,
    subtotalMinor: row.subtotalMinor,
    discountMinor: row.discountMinor,
    totalMinor: row.totalMinor,
    placedAt: row.placedAt.toISOString(),
    acceptedAt: row.acceptedAt?.toISOString() ?? null,
    readyAt: row.readyAt?.toISOString() ?? null,
    completedAt: row.completedAt?.toISOString() ?? null,
    rejectedAt: row.rejectedAt?.toISOString() ?? null,
    canceledAt: row.canceledAt?.toISOString() ?? null,
    cancelReason: row.cancelReason,
    items: row.items.map(toOrderItemDto),
  };
}

function toOrderItemDto(item: OrderItem): OrderItemDto {
  return {
    id: item.id,
    productId: item.productId,
    nameI18n: item.nameSnapshotI18n as OrderItemDto['nameI18n'],
    unitPriceMinor: item.unitPriceMinor,
    quantity: item.quantity,
    lineTotalMinor: item.lineTotalMinor,
    notes: item.notes,
  };
}

/**
 * Thin realtime payload — clients refetch details via API.
 */
export function toOrderRealtimeEvent(
  row: OrderRow,
  eventType: OrderRealtimeEvent['eventType'],
): OrderRealtimeEvent {
  return {
    eventType,
    orderId: row.id,
    restaurantId: row.restaurantId,
    status: row.status,
    publicCode: row.publicCode,
    tableCode: row.table.code,
    totalMinor: row.totalMinor,
    currency: row.currency,
    placedAt: row.placedAt.toISOString(),
  };
}
