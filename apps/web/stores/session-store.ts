'use client';

import type { QrValidateResponse } from '@restaurant-saas/shared';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface CustomerSessionState {
  restaurantId: string | null;
  restaurantSlug: string | null;
  tableId: string | null;
  tableCode: string | null;
  qrTokenId: string | null;
  /**
   * Populates table context only from a successful server QR validate response.
   * Never call this with URL/query table ids alone.
   */
  setFromQrValidate: (payload: QrValidateResponse) => void;
  clearSession: () => void;
}

/**
 * Client mirror of QR-validated table context for UX.
 * Authoritative binding still lives on the server via the opaque QR token.
 */
export const useSessionStore = create<CustomerSessionState>()(
  persist(
    (set) => ({
      restaurantId: null,
      restaurantSlug: null,
      tableId: null,
      tableCode: null,
      qrTokenId: null,
      setFromQrValidate: (payload) =>
        set({
          restaurantId: payload.restaurantId,
          restaurantSlug: payload.restaurantSlug,
          tableId: payload.tableId,
          tableCode: payload.tableCode,
          qrTokenId: payload.qrTokenId,
        }),
      clearSession: () =>
        set({
          restaurantId: null,
          restaurantSlug: null,
          tableId: null,
          tableCode: null,
          qrTokenId: null,
        }),
    }),
    { name: 'customer-qr-session' },
  ),
);
