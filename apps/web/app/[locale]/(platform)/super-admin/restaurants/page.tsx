import { getTranslations, setRequestLocale } from 'next-intl/server';

export default async function SuperAdminRestaurantsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('PlatformShell');

  return (
    <div className="panel stack">
      <h1>{t('title')}</h1>
      <p className="muted">{t('placeholder')}</p>
    </div>
  );
}
