'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface CartLine {
  productId: string;
  quantity: number;
}

interface CartState {
  restaurantId: string | null;
  lines: CartLine[];
  /**
   * Binds the cart to a restaurant. Clears lines when the restaurant changes.
   */
  ensureRestaurant: (restaurantId: string) => void;
  addProduct: (productId: string, quantity?: number) => void;
  setQuantity: (productId: string, quantity: number) => void;
  removeProduct: (productId: string) => void;
  clear: () => void;
}

/**
 * Local cart state only — product ids + quantities.
 * Never stores client prices; totals are derived from TanStack Query catalog data.
 */
export const useCartStore = create<CartState>()(
  persist(
    (set, get) => ({
      restaurantId: null,
      lines: [],
      ensureRestaurant: (restaurantId) => {
        const current = get().restaurantId;
        if (current && current !== restaurantId) {
          set({ restaurantId, lines: [] });
          return;
        }
        if (!current) {
          set({ restaurantId });
        }
      },
      addProduct: (productId, quantity = 1) => {
        const qty = Math.max(1, Math.min(99, quantity));
        set((state) => {
          const existing = state.lines.find((line) => line.productId === productId);
          if (existing) {
            return {
              lines: state.lines.map((line) =>
                line.productId === productId
                  ? { ...line, quantity: Math.min(99, line.quantity + qty) }
                  : line,
              ),
            };
          }
          return { lines: [...state.lines, { productId, quantity: qty }] };
        });
      },
      setQuantity: (productId, quantity) => {
        if (quantity <= 0) {
          get().removeProduct(productId);
          return;
        }
        set((state) => ({
          lines: state.lines.map((line) =>
            line.productId === productId
              ? { ...line, quantity: Math.min(99, quantity) }
              : line,
          ),
        }));
      },
      removeProduct: (productId) => {
        set((state) => ({
          lines: state.lines.filter((line) => line.productId !== productId),
        }));
      },
      clear: () => set({ lines: [], restaurantId: get().restaurantId }),
    }),
    { name: 'customer-cart' },
  ),
);
