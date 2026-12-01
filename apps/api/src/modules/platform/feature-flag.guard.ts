import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';

import { REQUIRED_FEATURES_KEY } from '../../common/decorators/require-features.decorator';
import type { TenantContext } from '../tenancy/tenant.types';
import { FeaturesService } from './features.service';

/**
 * Enforces `@RequireFeatures(...)` against plan + restaurant overrides.
 */
@Injectable()
export class FeatureFlagGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly features: FeaturesService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const required = this.reflector.getAllAndOverride<string[]>(REQUIRED_FEATURES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required || required.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest<
      Request & { tenant?: TenantContext }
    >();
    const restaurantId = request.tenant?.restaurantId;
    if (!restaurantId) {
      throw new ForbiddenException({
        code: 'FEATURE_CONTEXT_MISSING',
        message: 'Tenant context required for feature checks',
      });
    }

    const enabled = await this.features.resolveFeatureCodes(restaurantId);
    const missing = required.filter((code) => !enabled.includes(code));
    if (missing.length > 0) {
      throw new ForbiddenException({
        code: 'FEATURE_DISABLED',
        message: `Missing features: ${missing.join(', ')}`,
      });
    }
    return true;
  }
}
