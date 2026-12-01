import { setRequestLocale } from 'next-intl/server';

/**
 * QR entry route shell — token validation lands in Phase 3.
 */
export default async function QrEntryPage({
  params,
}: {
  params: Promise<{ locale: string; token: string }>;
}) {
  const { locale, token } = await params;
  setRequestLocale(locale);

  return (
    <div className="panel stack">
      <h1>QR entry</h1>
      <p className="muted">Token captured: {token}</p>
      <p className="muted">Validation and order-session issuance arrive in Phase 3.</p>
    </div>
  );
}
