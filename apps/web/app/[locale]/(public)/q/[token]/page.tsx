import { setRequestLocale } from 'next-intl/server';

import { QrEntry } from '@/features/public/qr-entry';

/**
 * Public QR entry — resolves restaurant/table via the opaque token API.
 */
export default async function QrEntryPage({
  params,
}: {
  params: Promise<{ locale: string; token: string }>;
}) {
  const { locale, token } = await params;
  setRequestLocale(locale);
  return (
    <main>
      <QrEntry token={token} />
    </main>
  );
}
