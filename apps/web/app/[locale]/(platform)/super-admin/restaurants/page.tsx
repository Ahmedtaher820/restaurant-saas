import { setRequestLocale } from 'next-intl/server';

import { PlatformRestaurantsManager } from '@/features/platform/restaurants-manager';

export default async function SuperAdminRestaurantsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <PlatformRestaurantsManager />;
}
