import { getTextDirection, type Locale } from '@restaurant-saas/shared';
import { Fraunces, IBM_Plex_Sans_Arabic, Source_Sans_3 } from 'next/font/google';
import { NextIntlClientProvider } from 'next-intl';
import { getMessages, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';

import { AppProviders } from '@/components/providers/app-providers';
import { routing } from '@/i18n/routing';

const display = Fraunces({
  subsets: ['latin'],
  variable: '--font-display-face',
  weight: ['500', '600', '700'],
});

const sansArabic = IBM_Plex_Sans_Arabic({
  subsets: ['arabic', 'latin'],
  variable: '--font-sans-arabic',
  weight: ['400', '500', '600', '700'],
});

const sansLatin = Source_Sans_3({
  subsets: ['latin'],
  variable: '--font-sans-latin',
  weight: ['400', '600'],
});

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;

  if (!routing.locales.includes(locale as Locale)) {
    notFound();
  }

  setRequestLocale(locale);
  const messages = await getMessages();
  const dir = getTextDirection(locale as Locale);

  return (
    <html
      lang={locale}
      dir={dir}
      className={`${display.variable} ${sansArabic.variable} ${sansLatin.variable}`}
    >
      <body>
        <NextIntlClientProvider messages={messages}>
          <AppProviders>{children}</AppProviders>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
