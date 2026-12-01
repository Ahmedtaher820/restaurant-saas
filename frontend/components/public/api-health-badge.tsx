'use client';

import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';

import { fetchApiHealth } from '@/lib/api-client';
import { queryKeys } from '@/lib/query-keys';

/**
 * Demonstrates Next.js → NestJS communication via TanStack Query.
 */
export function ApiHealthBadge() {
  const t = useTranslations('HomePage');
  const query = useQuery({
    queryKey: queryKeys.health,
    queryFn: fetchApiHealth,
    retry: 1,
  });

  if (query.isLoading) {
    return <p>{t('loading')}</p>;
  }

  if (query.isError || !query.data) {
    return <p>{t('error')}</p>;
  }

  return (
    <p>
      {t('apiStatus')}: <strong>{query.data.status}</strong> (db {query.data.checks.database})
    </p>
  );
}
