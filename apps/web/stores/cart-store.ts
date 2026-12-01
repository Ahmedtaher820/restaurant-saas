import { create } from 'zustand';

export interface CartLine {
  productId: string;
  quantity: number;
}

interface CartState {
  restaurantId: string | null;
  lines: CartLine[];
  setRestaurantId: (restaurantId: string) => void;
  clear: () => void;
}

/**
 * Client-side cart store (populated in later ordering phases).
 */
export const useCartStore = create<CartState>((set) => ({
  restaurantId: null,
  lines: [],
  setRestaurantId: (restaurantId) => set({ restaurantId, lines: [] }),
  clear: () => set({ restaurantId: null, lines: [] }),
}));
