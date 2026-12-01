import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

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
