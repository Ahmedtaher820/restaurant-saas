import { jwtVerify } from 'jose';
import createMiddleware from 'next-intl/middleware';
import { type NextRequest, NextResponse } from 'next/server';

import { routing } from './i18n/routing';

const intlMiddleware = createMiddleware(routing);

const ACCESS_COOKIE = 'access_token';

function isProtectedPath(pathname: string): boolean {
  return (
    /\/(admin)(\/|$)/.test(pathname) ||
    /\/(super-admin)(\/|$)/.test(pathname)
  );
}

function isLoginPath(pathname: string): boolean {
  return /\/login\/?$/.test(pathname);
}

/**
 * Locale routing + cookie presence / JWT integrity checks for protected shells.
 */
export default async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const accessToken = request.cookies.get(ACCESS_COOKIE)?.value;
  const secret = process.env.JWT_ACCESS_SECRET;

  if (isProtectedPath(pathname)) {
    if (!accessToken || !secret) {
      const locale = pathname.split('/')[1] || routing.defaultLocale;
      const loginUrl = new URL(`/${locale}/login`, request.url);
      loginUrl.searchParams.set('next', pathname);
      return NextResponse.redirect(loginUrl);
    }

    try {
      await jwtVerify(accessToken, new TextEncoder().encode(secret));
    } catch {
      const locale = pathname.split('/')[1] || routing.defaultLocale;
      const loginUrl = new URL(`/${locale}/login`, request.url);
      loginUrl.searchParams.set('next', pathname);
      const response = NextResponse.redirect(loginUrl);
      response.cookies.delete(ACCESS_COOKIE);
      return response;
    }
  }

  if (isLoginPath(pathname) && accessToken && secret) {
    try {
      const { payload } = await jwtVerify(accessToken, new TextEncoder().encode(secret));
      const locale = pathname.split('/')[1] || routing.defaultLocale;
      const role = typeof payload.role === 'string' ? payload.role : '';
      const destination =
        role === 'SUPER_ADMIN' || role === 'PLATFORM_SUPPORT'
          ? `/${locale}/super-admin/restaurants`
          : `/${locale}/admin/dashboard`;
      return NextResponse.redirect(new URL(destination, request.url));
    } catch {
      // fall through to login page
    }
  }

  return intlMiddleware(request);
}

export const config = {
  // Exclude Next internals, static files, and the `/backend` BFF rewrite prefix
  // so public/admin API calls are not locale-prefixed by next-intl.
  matcher: ['/', '/(ar|en)/:path*', '/((?!_next|_vercel|backend|.*\\..*).*)'],
};
