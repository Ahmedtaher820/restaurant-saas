import { MemberRole, UserRole, type AuthUser } from '@restaurant-saas/shared';

/**
 * Whether the user may mutate restaurant settings (profile/branding/media).
 */
export function canManageRestaurant(user: AuthUser | null | undefined): boolean {
  if (!user) {
    return false;
  }
  return (
    user.role === UserRole.SUPER_ADMIN ||
    user.role === UserRole.RESTAURANT_OWNER ||
    user.role === UserRole.RESTAURANT_MANAGER
  );
}

/**
 * Whether the user may view the restaurant admin shell.
 */
export function canViewAdmin(user: AuthUser | null | undefined): boolean {
  if (!user) {
    return false;
  }
  return (
    user.role === UserRole.SUPER_ADMIN ||
    user.role === UserRole.RESTAURANT_OWNER ||
    user.role === UserRole.RESTAURANT_MANAGER ||
    user.role === UserRole.RESTAURANT_STAFF
  );
}

/**
 * Maps platform role to a membership-like capability label for UI copy.
 */
export function viewerCapabilityLabel(
  user: AuthUser | null | undefined,
  memberRole: MemberRole | null | undefined,
): string {
  if (!user) {
    return 'guest';
  }
  if (user.role === UserRole.SUPER_ADMIN) {
    return 'super_admin';
  }
  if (memberRole === MemberRole.OWNER || user.role === UserRole.RESTAURANT_OWNER) {
    return 'owner';
  }
  if (memberRole === MemberRole.MANAGER || user.role === UserRole.RESTAURANT_MANAGER) {
    return 'manager';
  }
  return 'staff';
}
