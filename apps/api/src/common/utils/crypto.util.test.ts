import { describe, expect, it } from 'vitest';

import { generateOpaqueToken, hashQrToken, hashToken, safeEqual } from './crypto.util';

describe('crypto utils', () => {
  it('generates high-entropy opaque tokens', () => {
    const a = generateOpaqueToken(32);
    const b = generateOpaqueToken(32);
    expect(a).not.toEqual(b);
    expect(a.length).toBeGreaterThanOrEqual(40);
  });

  it('hashes refresh tokens with sha256', () => {
    expect(hashToken('abc')).toHaveLength(64);
  });

  it('HMACs QR tokens with pepper (not reversible, pepper-sensitive)', () => {
    const token = generateOpaqueToken(32);
    const hashA = hashQrToken(token, 'pepper-aaaaaaaaaaaaaaaaaaaaaaaaaaaa');
    const hashB = hashQrToken(token, 'pepper-bbbbbbbbbbbbbbbbbbbbbbbbbbbb');
    expect(hashA).not.toEqual(hashB);
    expect(hashA).toEqual(hashQrToken(token, 'pepper-aaaaaaaaaaaaaaaaaaaaaaaaaaaa'));
  });

  it('compares strings in constant time', () => {
    expect(safeEqual('same', 'same')).toBe(true);
    expect(safeEqual('same', 'diff')).toBe(false);
  });
});
