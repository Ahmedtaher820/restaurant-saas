import type { MemberRole } from '@restaurant-saas/shared';

/**
 * Verified tenant authorization context for the current request.
 * Always resolved server-side — never taken from an untrusted body field alone.
 */
export interface TenantContext {
  restaurantId: string;
  memberRole: MemberRole | null;
  via: 'membership' | 'super_admin';
}
