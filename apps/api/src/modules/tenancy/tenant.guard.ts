import {
  CanActivate,
  ExecutionContext,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';

import {
  TENANT_ACCESS_KEY,
  type TenantAccessOptions,
} from '../../common/decorators/tenant.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import { TenantAccessService } from './tenant-access.service';
import type { TenantContext } from './tenant.types';

/**
 * Attaches a verified `request.tenant` for routes marked with `@RequireTenant()`.
 *
 * Authorization source order for restaurant users:
 * 1. Route param (when configured) — still membership-checked
 * 2. `X-Restaurant-Id` header — still membership-checked
 * 3. JWT `restaurantId` claim — still membership-checked
 *
 * Body `restaurantId` is intentionally ignored for authorization.
 */
@Injectable()
export class TenantGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tenantAccess: TenantAccessService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const options = this.reflector.getAllAndOverride<TenantAccessOptions | undefined>(
      TENANT_ACCESS_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!options) {
      return true;
    }

    const request = context.switchToHttp().getRequest<
      Request & { user?: AuthenticatedUser; tenant?: TenantContext; params: Record<string, string> }
    >();
    const user = request.user;
    if (!user) {
      return false;
    }

    const paramName = options.restaurantIdParam ?? 'restaurantId';
    const fromParam = request.params?.[paramName];
    const fromHeader = request.header('x-restaurant-id');
    const requestedRestaurantId = fromParam || fromHeader || user.restaurantId || null;

    request.tenant = await this.tenantAccess.resolveTenantAccess(
      user,
      requestedRestaurantId,
      options.memberRoles,
    );
    return true;
  }
}
