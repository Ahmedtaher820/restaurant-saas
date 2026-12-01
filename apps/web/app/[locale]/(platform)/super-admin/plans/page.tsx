import { setRequestLocale } from 'next-intl/server';

import { PlatformPlansManager } from '@/features/platform/plans-manager';

export default async function SuperAdminPlansPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <PlatformPlansManager />;
}
