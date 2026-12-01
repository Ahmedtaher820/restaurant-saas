import { SetMetadata } from '@nestjs/common';
import type { UserRole } from '@restaurant-saas/shared';

export const ROLES_KEY = 'roles';

/**
 * Restricts a route to one or more platform/restaurant roles.
 */
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);
