import { create } from 'zustand';

interface SessionState {
  /** Mirror of server order-session claims for client UX only. */
  restaurantId: string | null;
  tableId: string | null;
  setSession: (input: { restaurantId: string; tableId: string }) => void;
  clearSession: () => void;
}

/**
 * Non-authoritative mirror of the customer order session.
 * The httpOnly cookie remains the source of truth (Phase 3+).
 */
export const useSessionStore = create<SessionState>((set) => ({
  restaurantId: null,
  tableId: null,
  setSession: ({ restaurantId, tableId }) => set({ restaurantId, tableId }),
  clearSession: () => set({ restaurantId: null, tableId: null }),
}));
