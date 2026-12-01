'use client';

import { useQuery } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import type { CSSProperties } from 'react';

import { ErrorState } from '@/components/ui/error-state';
import { LoadingState } from '@/components/ui/loading-state';
import { PageHeader } from '@/components/ui/page-header';
import { fetchDashboardOverview } from '@/lib/restaurant-api';
import { queryKeys } from '@/lib/query-keys';
import { viewerCapabilityLabel } from '@/lib/permissions';
import { useAuthStore } from '@/stores/auth-store';

/**
 * Basic restaurant admin dashboard overview.
 */
export function DashboardOverview() {
  const t = useTranslations('DashboardPage');
  const locale = useLocale() as 'ar' | 'en';
  const user = useAuthStore((state) => state.user);

  const overviewQuery = useQuery({
    queryKey: queryKeys.dashboardOverview,
    queryFn: fetchDashboardOverview,
  });

  if (overviewQuery.isLoading) {
    return <LoadingState />;
  }

  if (overviewQuery.isError || !overviewQuery.data) {
    return <ErrorState onRetry={() => void overviewQuery.refetch()} />;
  }

  const data = overviewQuery.data;
  const name = data.restaurantName[locale] || data.restaurantName.en;
  const capability = viewerCapabilityLabel(user, data.viewerMemberRole);

  return (
    <div className="stack admin-stack">
      <PageHeader title={t('title')} description={t('description', { name })} />

      <section
        className="overview-hero"
        style={
          {
            '--brand-primary': data.branding.primaryColor,
            '--brand-secondary': data.branding.secondaryColor,
            '--brand-accent': data.branding.accentColor,
          } as CSSProperties
        }
      >
        <div className="overview-hero-copy">
          <p className="eyebrow">{data.slug}</p>
          <h2>{name}</h2>
          <p>
            {t('status', { status: data.isActive ? t('active') : t('inactive') })} ·{' '}
            {t('role', { role: t(`roles.${capability}`) })}
          </p>
        </div>
        {data.logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={data.logoUrl.replace('http://127.0.0.1:3001/api/v1', '/backend')} alt="" className="overview-logo" />
        ) : null}
      </section>

      <section className="stat-grid" aria-label={t('statsLabel')}>
        <article className="stat-tile">
          <p className="stat-label">{t('members')}</p>
          <p className="stat-value">{data.memberCount}</p>
        </article>
        <article className="stat-tile">
          <p className="stat-label">{t('media')}</p>
          <p className="stat-value">{data.mediaCount}</p>
        </article>
        <article className="stat-tile">
          <p className="stat-label">{t('products')}</p>
          <p className="stat-value">{data.productCount}</p>
        </article>
        <article className="stat-tile">
          <p className="stat-label">{t('orders')}</p>
          <p className="stat-value">{data.orderCount}</p>
        </article>
      </section>
    </div>
  );
}
