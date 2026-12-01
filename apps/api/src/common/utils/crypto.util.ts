import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

/**
 * Generates a URL-safe opaque token.
 *
 * @param bytes - Entropy size in bytes
 */
export function generateOpaqueToken(bytes = 32): string {
  return randomBytes(bytes).toString('base64url');
}

/**
 * Hashes a refresh/CSRF token for at-rest comparison without storing plaintext.
 *
 * @param token - Raw token value
 */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/**
 * HMAC-SHA256 hash for QR tokens (pepper required). Never store the raw QR secret.
 *
 * @param token - Raw high-entropy QR token
 * @param pepper - Server-side QR pepper
 */
export function hashQrToken(token: string, pepper: string): string {
  return createHmac('sha256', pepper).update(token).digest('hex');
}

/**
 * Constant-time string equality for token comparisons.
 */
export function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) {
    return false;
  }
  return timingSafeEqual(left, right);
}
