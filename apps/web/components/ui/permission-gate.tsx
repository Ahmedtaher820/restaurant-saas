'use client';

import type { ReactNode } from 'react';

import { useAuthStore } from '@/stores/auth-store';
import { canManageRestaurant } from '@/lib/permissions';

interface PermissionGateProps {
  mode?: 'manage' | 'view';
  children: ReactNode;
  fallback?: ReactNode;
}

/**
 * Renders children only when the signed-in user has the required capability.
 */
export function PermissionGate({
  mode = 'manage',
  children,
  fallback = null,
}: PermissionGateProps) {
  const user = useAuthStore((state) => state.user);
  const allowed = mode === 'manage' ? canManageRestaurant(user) : Boolean(user);
  if (!allowed) {
    return <>{fallback}</>;
  }
  return <>{children}</>;
}
