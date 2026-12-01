'use client';

import type { AuthUser } from '@restaurant-saas/shared';
import { create } from 'zustand';

interface AuthState {
  user: AuthUser | null;
  setUser: (user: AuthUser | null) => void;
  clear: () => void;
}

/**
 * In-memory auth user mirror. Tokens stay in httpOnly cookies only.
 */
export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  setUser: (user) => set({ user }),
  clear: () => set({ user: null }),
}));
