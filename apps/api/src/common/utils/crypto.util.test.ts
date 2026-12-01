import { describe, expect, it } from 'vitest';

import { generateOpaqueToken, hashToken, safeEqual } from './crypto.util';

describe('crypto.util', () => {
  it('generates high-entropy opaque tokens', () => {
    const a = generateOpaqueToken(32);
    const b = generateOpaqueToken(32);
    expect(a).not.toEqual(b);
    expect(a.length).toBeGreaterThan(40);
  });

  it('hashes tokens deterministically', () => {
    expect(hashToken('abc')).toEqual(hashToken('abc'));
    expect(hashToken('abc')).not.toEqual(hashToken('abcd'));
  });

  it('compares strings in constant time', () => {
    expect(safeEqual('token-one', 'token-one')).toBe(true);
    expect(safeEqual('token-one', 'token-two')).toBe(false);
  });
});
