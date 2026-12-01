import { createParamDecorator, SetMetadata, type ExecutionContext } from '@nestjs/common';
import type { MemberRole } from '@restaurant-saas/shared';

import type { TenantContext } from '../../modules/tenancy/tenant.types';

export const TENANT_ACCESS_KEY = 'tenantAccess';

export interface TenantAccessOptions {
  /**
   * Membership roles allowed for restaurant-scoped routes.
   * Super admins bypass membership checks and must pass an explicit restaurant id param.
   */
  memberRoles?: MemberRole[];
  /**
   * Route param name that carries the restaurant id for platform operators.
   * Restaurant users never authorize via this alone — membership is always verified.
   */
  restaurantIdParam?: string;
}

/**
 * Requires a verified tenant context (membership or super-admin acting on a restaurant).
 */
export const RequireTenant = (options: TenantAccessOptions = {}) =>
  SetMetadata(TENANT_ACCESS_KEY, options);

/**
 * Returns the request tenant context attached by `TenantGuard`.
 */
export const CurrentTenant = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): TenantContext => {
    const request = ctx.switchToHttp().getRequest<{ tenant: TenantContext }>();
    return request.tenant;
  },
);
