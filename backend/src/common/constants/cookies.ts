/** HTTP-only JWT access cookie name. */
export const ACCESS_COOKIE = 'access_token';

/** HTTP-only refresh cookie name. */
export const REFRESH_COOKIE = 'refresh_token';

/** Readable CSRF cookie used for double-submit validation. */
export const CSRF_COOKIE = 'csrf_token';

/** HTTP-only customer dining session after QR validate. */
export const ORDER_SESSION_COOKIE = 'order_session';

/** Header clients must send with mutating cookie-authenticated requests. */
export const CSRF_HEADER = 'x-csrf-token';

/** Optional header for place-order idempotency (body key is preferred). */
export const IDEMPOTENCY_HEADER = 'idempotency-key';
