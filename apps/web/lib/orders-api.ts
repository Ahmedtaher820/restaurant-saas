import {
  orderDtoSchema,
  type OrderDto,
  type PlaceOrderInput,
  type UpdateOrderStatusInput,
} from '@restaurant-saas/shared';
import { z } from 'zod';

import { apiRequest, fetchCsrfToken, getCsrfToken } from './api-client';

async function ensureCsrf(): Promise<void> {
  if (!getCsrfToken()) {
    await fetchCsrfToken();
  }
}

/**
 * Places a customer order. Prices and table binding are enforced server-side.
 */
export async function placeOrder(input: PlaceOrderInput): Promise<OrderDto> {
  await ensureCsrf();
  return orderDtoSchema.parse(
    await apiRequest<unknown>('/public/orders', {
      method: 'POST',
      csrf: true,
      headers: {
        'Idempotency-Key': input.idempotencyKey,
      },
      body: JSON.stringify(input),
    }),
  );
}

/**
 * Tracks a customer order by opaque tracking token.
 */
export async function trackOrder(trackingToken: string): Promise<OrderDto> {
  return orderDtoSchema.parse(
    await apiRequest<unknown>(`/public/orders/track/${encodeURIComponent(trackingToken)}`),
  );
}

/**
 * Cancels a PENDING customer order via its tracking token.
 */
export async function cancelTrackedOrder(trackingToken: string): Promise<OrderDto> {
  await ensureCsrf();
  return orderDtoSchema.parse(
    await apiRequest<unknown>(
      `/public/orders/track/${encodeURIComponent(trackingToken)}/cancel`,
      {
        method: 'POST',
        csrf: true,
      },
    ),
  );
}

/**
 * Lists restaurant orders for the admin board.
 */
export async function fetchAdminOrders(status?: string): Promise<OrderDto[]> {
  const query = status ? `?status=${encodeURIComponent(status)}` : '';
  return z.array(orderDtoSchema).parse(await apiRequest<unknown>(`/admin/orders${query}`));
}

/**
 * Loads one admin order.
 */
export async function fetchAdminOrder(orderId: string): Promise<OrderDto> {
  return orderDtoSchema.parse(await apiRequest<unknown>(`/admin/orders/${orderId}`));
}

/**
 * Transitions order status via the server state machine.
 */
export async function updateOrderStatus(
  orderId: string,
  input: UpdateOrderStatusInput,
): Promise<OrderDto> {
  await ensureCsrf();
  return orderDtoSchema.parse(
    await apiRequest<unknown>(`/admin/orders/${orderId}/status`, {
      method: 'PATCH',
      csrf: true,
      body: JSON.stringify(input),
    }),
  );
}
