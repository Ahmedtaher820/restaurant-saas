import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';

import { CSRF_COOKIE, CSRF_HEADER } from '../../../common/constants/cookies';
import { SKIP_CSRF_KEY } from '../../../common/decorators/skip-csrf.decorator';
import { safeEqual } from '../../../common/utils/crypto.util';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Double-submit CSRF protection for all mutating requests.
 * Clients must call `GET /auth/csrf` (or login) before state-changing calls.
 */
@Injectable()
export class CsrfGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const skip = this.reflector.getAllAndOverride<boolean>(SKIP_CSRF_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (skip) {
      return true;
    }

    const request = context.switchToHttp().getRequest<Request>();
    if (SAFE_METHODS.has(request.method.toUpperCase())) {
      return true;
    }

    const csrfCookie = request.cookies?.[CSRF_COOKIE];
    const headerValue = request.header(CSRF_HEADER);
    if (
      typeof csrfCookie !== 'string' ||
      typeof headerValue !== 'string' ||
      csrfCookie.length < 16 ||
      !safeEqual(csrfCookie, headerValue)
    ) {
      throw new ForbiddenException({
        code: 'CSRF_INVALID',
        message: 'CSRF token missing or invalid',
      });
    }

    return true;
  }
}
