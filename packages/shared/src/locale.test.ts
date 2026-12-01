import { describe, expect, it } from 'vitest';

import { getTextDirection, i18nTextSchema } from './locale';

describe('getTextDirection', () => {
  it('returns rtl for Arabic', () => {
    expect(getTextDirection('ar')).toBe('rtl');
  });

  it('returns ltr for English', () => {
    expect(getTextDirection('en')).toBe('ltr');
  });
});

describe('i18nTextSchema', () => {
  it('accepts bilingual maps', () => {
    const parsed = i18nTextSchema.parse({ ar: 'مرحبا', en: 'Hello' });
    expect(parsed.en).toBe('Hello');
  });

  it('rejects incomplete maps', () => {
    expect(() => i18nTextSchema.parse({ ar: 'فقط' })).toThrow();
  });
});
