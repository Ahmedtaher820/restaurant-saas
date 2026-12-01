import type { UserRole } from '@restaurant-saas/shared';

/**
 * Authenticated principal attached to the request after JWT verification.
 */
export interface AuthenticatedUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  restaurantId: string | null;
  sessionId: string;
}

/**
 * Access-token JWT payload.
 */
export interface AccessTokenPayload {
  sub: string;
  role: UserRole;
  restaurantId: string | null;
  sid: string;
  email: string;
  fullName: string;
}
