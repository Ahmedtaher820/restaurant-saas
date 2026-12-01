import { z } from 'zod';

/** Supported UI and catalog locales. */
export const Locale = {
  ar: 'ar',
  en: 'en',
} as const;

/** @see Locale */
export type Locale = (typeof Locale)[keyof typeof Locale];

/** Zod schema for locale codes. */
export const localeSchema = z.enum(['ar', 'en']);

/**
 * Catalog text stored as bilingual JSONB maps.
 */
export const i18nTextSchema = z
  .object({
    ar: z.string().min(1),
    en: z.string().min(1),
  })
  .strict();

/** @see i18nTextSchema */
export type I18nText = z.infer<typeof i18nTextSchema>;

/**
 * Returns the text-direction for a locale.
 *
 * @param locale - Active UI locale
 */
export function getTextDirection(locale: Locale): 'rtl' | 'ltr' {
  return locale === 'ar' ? 'rtl' : 'ltr';
}
