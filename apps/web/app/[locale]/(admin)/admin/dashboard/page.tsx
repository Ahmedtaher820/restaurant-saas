import { getTranslations, setRequestLocale } from 'next-intl/server';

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
    </div>
  );
}
