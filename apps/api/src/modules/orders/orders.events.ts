import { Injectable } from '@nestjs/common';
import type { OrderRealtimeEvent } from '@restaurant-saas/shared';

type Listener = (event: OrderRealtimeEvent) => void;

/**
 * In-process fan-out for order realtime events (gateway + optional SSE).
 */
@Injectable()
export class OrdersEvents {
  private readonly listeners = new Set<Listener>();

  emit(event: OrderRealtimeEvent): void {
    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch {
        // Ignore listener failures so one bad subscriber cannot break emits.
      }
    }
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
}
