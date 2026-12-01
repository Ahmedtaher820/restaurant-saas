import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import type { Request } from 'express';

import { CSRF_COOKIE, CSRF_HEADER } from '../../../common/constants/cookies';
import { safeEqual } from '../../../common/utils/crypto.util';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Double-submit CSRF protection for all mutating requests.
 * Clients must call `GET /auth/csrf` (or login) before state-changing calls.
 */
@Injectable()
export class CsrfGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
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
