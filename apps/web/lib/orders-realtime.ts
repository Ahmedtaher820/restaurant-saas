import {
  orderRealtimeEventSchema,
  type OrderRealtimeEvent,
} from '@restaurant-saas/shared';
import { io, type Socket } from 'socket.io-client';

import { getWebEnv } from './env';

export type OrdersRealtimeStatus = 'connecting' | 'connected' | 'disconnected' | 'forbidden';

export interface OrdersRealtimeHandlers {
  onEvent: (event: OrderRealtimeEvent) => void;
  onStatus: (status: OrdersRealtimeStatus) => void;
}

/**
 * Subscribes to restaurant order events over the Nest Socket.IO gateway.
 * Uses same-origin cookies by default; never embeds service-role keys.
 */
export function connectOrdersRealtime(
  restaurantId: string,
  handlers: OrdersRealtimeHandlers,
): () => void {
  const env = getWebEnv();
  const baseUrl = env.NEXT_PUBLIC_WS_URL || undefined;
  let socket: Socket | null = null;
  let closed = false;

  const connect = () => {
    if (closed) {
      return;
    }
    handlers.onStatus('connecting');
    socket = io(baseUrl ? `${baseUrl.replace(/\/$/, '')}/orders` : '/orders', {
      path: '/socket.io',
      withCredentials: true,
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1200,
      reconnectionDelayMax: 8000,
    });

    socket.on('connect', () => {
      socket?.emit(
        'orders.subscribe',
        { restaurantId },
        (response: { ok?: boolean; error?: string } | undefined) => {
          if (!response?.ok) {
            handlers.onStatus(response?.error === 'FORBIDDEN' ? 'forbidden' : 'disconnected');
            socket?.disconnect();
            return;
          }
          handlers.onStatus('connected');
        },
      );
    });

    socket.on('order.event', (payload: unknown) => {
      const parsed = orderRealtimeEventSchema.safeParse(payload);
      if (parsed.success) {
        handlers.onEvent(parsed.data);
      }
    });

    socket.on('disconnect', () => {
      if (!closed) {
        handlers.onStatus('disconnected');
      }
    });

    socket.on('connect_error', () => {
      handlers.onStatus('disconnected');
    });
  };

  connect();

  return () => {
    closed = true;
    socket?.removeAllListeners();
    socket?.disconnect();
    socket = null;
  };
}

/**
 * Short notification beep for new pending orders (no external asset).
 */
export function playOrderNotificationSound(): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) {
      return;
    }
    const ctx = new AudioCtx();
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.value = 880;
    gain.gain.value = 0.04;
    oscillator.connect(gain);
    gain.connect(ctx.destination);
    oscillator.start();
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.35);
    oscillator.stop(ctx.currentTime + 0.36);
    void ctx.resume();
    window.setTimeout(() => {
      void ctx.close();
    }, 500);
  } catch {
    // Audio may be blocked until a user gesture; ignore.
  }
}
