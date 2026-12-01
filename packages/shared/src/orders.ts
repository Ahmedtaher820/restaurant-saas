import { z } from 'zod';

import { OrderStatus } from './enums';
import { i18nNameSchema } from './tenant';

export const orderStatusSchema = z.nativeEnum(OrderStatus);

/** Cart line accepted from the client — quantity only; prices are server-side. */
export const placeOrderLineSchema = z
  .object({
    productId: z.string().uuid(),
    quantity: z.number().int().positive().max(99),
  })
  .strict();

export const placeOrderSchema = z
  .object({
    restaurantSlug: z.string().min(1).max(80),
    lines: z.array(placeOrderLineSchema).min(1).max(100),
    notes: z.string().max(500).optional(),
    customerName: z.string().max(120).optional(),
    /** Optional offer; discount is computed server-side after schedule/eligibility checks. */
    offerId: z.string().uuid().optional(),
    idempotencyKey: z.string().uuid(),
  })
  .strict();

export type PlaceOrderInput = z.infer<typeof placeOrderSchema>;

export const updateOrderStatusSchema = z
  .object({
    status: orderStatusSchema,
    note: z.string().max(500).optional(),
  })
  .strict();

export type UpdateOrderStatusInput = z.infer<typeof updateOrderStatusSchema>;

export const orderItemDtoSchema = z
  .object({
    id: z.string().uuid(),
    productId: z.string().uuid().nullable(),
    nameI18n: i18nNameSchema,
    unitPriceMinor: z.number().int().nonnegative(),
    quantity: z.number().int().positive(),
    lineTotalMinor: z.number().int().nonnegative(),
    notes: z.string().nullable(),
  })
  .strict();

export type OrderItemDto = z.infer<typeof orderItemDtoSchema>;

export const orderDtoSchema = z
  .object({
    id: z.string().uuid(),
    restaurantId: z.string().uuid(),
    tableId: z.string().uuid(),
    tableCode: z.string(),
    qrTokenId: z.string().uuid(),
    publicCode: z.string(),
    trackingToken: z.string(),
    status: orderStatusSchema,
    customerName: z.string().nullable(),
    notes: z.string().nullable(),
    currency: z.string().length(3),
    subtotalMinor: z.number().int().nonnegative(),
    discountMinor: z.number().int().nonnegative(),
    totalMinor: z.number().int().nonnegative(),
    placedAt: z.string(),
    acceptedAt: z.string().nullable(),
    readyAt: z.string().nullable(),
    completedAt: z.string().nullable(),
    rejectedAt: z.string().nullable(),
    canceledAt: z.string().nullable(),
    cancelReason: z.string().nullable(),
    items: z.array(orderItemDtoSchema),
  })
  .strict();

export type OrderDto = z.infer<typeof orderDtoSchema>;

export const orderRealtimeEventSchema = z
  .object({
    eventType: z.enum(['order.created', 'order.updated']),
    orderId: z.string().uuid(),
    restaurantId: z.string().uuid(),
    status: orderStatusSchema,
    publicCode: z.string(),
    tableCode: z.string(),
    totalMinor: z.number().int().nonnegative(),
    currency: z.string().length(3),
    placedAt: z.string(),
  })
  .strict();

export type OrderRealtimeEvent = z.infer<typeof orderRealtimeEventSchema>;

/** Allowed admin transitions (server enforces; clients must not invent paths). */
export const ORDER_STATUS_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  PENDING: [OrderStatus.ACCEPTED, OrderStatus.REJECTED, OrderStatus.CANCELLED],
  ACCEPTED: [OrderStatus.PREPARING, OrderStatus.CANCELLED],
  REJECTED: [],
  PREPARING: [OrderStatus.READY, OrderStatus.CANCELLED],
  READY: [OrderStatus.COMPLETED, OrderStatus.CANCELLED],
  COMPLETED: [],
  CANCELLED: [],
};
