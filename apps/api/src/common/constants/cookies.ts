/** HTTP-only JWT access cookie name. */
export const ACCESS_COOKIE = 'access_token';

/** HTTP-only refresh cookie name. */
export const REFRESH_COOKIE = 'refresh_token';

/** Readable CSRF cookie used for double-submit validation. */
export const CSRF_COOKIE = 'csrf_token';

/** Header clients must send with mutating cookie-authenticated requests. */
export const CSRF_HEADER = 'x-csrf-token';
