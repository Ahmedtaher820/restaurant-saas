import { describe, expect, it } from 'vitest';

import { OrderStatus } from './enums';
import { ORDER_STATUS_TRANSITIONS, placeOrderSchema } from './orders';

describe('order status transitions', () => {
  it('allows the kitchen happy path', () => {
    expect(ORDER_STATUS_TRANSITIONS.PENDING).toContain(OrderStatus.ACCEPTED);
    expect(ORDER_STATUS_TRANSITIONS.ACCEPTED).toContain(OrderStatus.PREPARING);
    expect(ORDER_STATUS_TRANSITIONS.PREPARING).toContain(OrderStatus.READY);
    expect(ORDER_STATUS_TRANSITIONS.READY).toContain(OrderStatus.COMPLETED);
  });

  it('treats rejected/completed/cancelled as terminal', () => {
    expect(ORDER_STATUS_TRANSITIONS.REJECTED).toEqual([]);
    expect(ORDER_STATUS_TRANSITIONS.COMPLETED).toEqual([]);
    expect(ORDER_STATUS_TRANSITIONS.CANCELLED).toEqual([]);
  });
});

describe('placeOrderSchema', () => {
  it('rejects client-supplied totals', () => {
    const parsed = placeOrderSchema.safeParse({
      restaurantSlug: 'demo',
      lines: [{ productId: '00000000-0000-4000-8000-000000000001', quantity: 1 }],
      idempotencyKey: '00000000-0000-4000-8000-000000000099',
      totalMinor: 9999,
    });
    expect(parsed.success).toBe(false);
  });
});
