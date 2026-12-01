import { getTranslations, setRequestLocale } from 'next-intl/server';

import { LogoutButton } from '@/features/auth/logout-button';

export default async function AdminDashboardPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('AdminShell');

  return (
    <div className="panel stack">
      <h1>{t('title')}</h1>
      <p className="muted">{t('placeholder')}</p>
      <LogoutButton />
    </div>
  );
}
