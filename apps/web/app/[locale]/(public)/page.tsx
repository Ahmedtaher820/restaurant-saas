import { getTranslations, setRequestLocale } from 'next-intl/server';

import { ApiHealthBadge } from '@/components/public/api-health-badge';
import { Link } from '@/i18n/navigation';

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('HomePage');

  return (
    <div className="stack">
      <header className="panel stack">
        <p className="muted">{t('brand')}</p>
        <h1 className="brand">{t('title')}</h1>
        <p className="muted">{t('description')}</p>
        <ApiHealthBadge />
        <div className="nav-row">
          <Link href="/login">{t('loginLink')}</Link>
          <Link href="/admin/dashboard">{t('adminLink')}</Link>
          <Link href="/super-admin/restaurants">{t('platformLink')}</Link>
        </div>
      </header>
    </div>
  );
}
