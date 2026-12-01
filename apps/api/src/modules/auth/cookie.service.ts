import { Injectable } from '@nestjs/common';
import type { CookieOptions, Response } from 'express';

import { ACCESS_COOKIE, CSRF_COOKIE, REFRESH_COOKIE } from '../../common/constants/cookies';
import { loadEnv } from '../../config/env';

/**
 * Issues and clears authentication cookies with secure defaults.
 */
@Injectable()
export class CookieService {
  private readonly env = loadEnv();

  /**
   * Writes access, refresh, and CSRF cookies onto the response.
   */
  setAuthCookies(
    res: Response,
    input: {
      accessToken: string;
      refreshToken: string;
      csrfToken: string;
      accessMaxAgeSeconds: number;
      refreshMaxAgeSeconds: number;
    },
  ): void {
    const base = this.baseOptions();
    const authPath = `${this.env.AUTH_COOKIE_PATH_PREFIX}/auth`;

    res.cookie(ACCESS_COOKIE, input.accessToken, {
      ...base,
      httpOnly: true,
      maxAge: input.accessMaxAgeSeconds * 1000,
      path: '/',
    });

    res.cookie(REFRESH_COOKIE, input.refreshToken, {
      ...base,
      httpOnly: true,
      maxAge: input.refreshMaxAgeSeconds * 1000,
      path: authPath,
    });

    res.cookie(CSRF_COOKIE, input.csrfToken, {
      ...base,
      httpOnly: false,
      maxAge: input.refreshMaxAgeSeconds * 1000,
      path: '/',
    });
  }

  /**
   * Clears authentication cookies (logout / hard revoke).
   */
  clearAuthCookies(res: Response): void {
    const base = this.baseOptions();
    const authPath = `${this.env.AUTH_COOKIE_PATH_PREFIX}/auth`;

    res.clearCookie(ACCESS_COOKIE, { ...base, httpOnly: true, path: '/' });
    res.clearCookie(REFRESH_COOKIE, { ...base, httpOnly: true, path: authPath });
    res.clearCookie(CSRF_COOKIE, { ...base, httpOnly: false, path: '/' });
  }

  /**
   * Sets only the CSRF cookie (bootstrap endpoint).
   */
  setCsrfCookie(res: Response, csrfToken: string): void {
    res.cookie(CSRF_COOKIE, csrfToken, {
      ...this.baseOptions(),
      httpOnly: false,
      maxAge: this.env.REFRESH_TOKEN_TTL_SECONDS * 1000,
      path: '/',
    });
  }

  /**
   * Updates access + CSRF cookies without touching the refresh cookie.
   */
  setAccessAndCsrfCookies(
    res: Response,
    input: {
      accessToken: string;
      csrfToken: string;
      accessMaxAgeSeconds: number;
      refreshMaxAgeSeconds: number;
    },
  ): void {
    const base = this.baseOptions();
    res.cookie(ACCESS_COOKIE, input.accessToken, {
      ...base,
      httpOnly: true,
      maxAge: input.accessMaxAgeSeconds * 1000,
      path: '/',
    });
    res.cookie(CSRF_COOKIE, input.csrfToken, {
      ...base,
      httpOnly: false,
      maxAge: input.refreshMaxAgeSeconds * 1000,
      path: '/',
    });
  }

  private baseOptions(): CookieOptions {
    return {
      secure: this.env.COOKIE_SECURE,
      sameSite: this.env.COOKIE_SAME_SITE,
    };
  }
}
