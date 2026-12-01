import { setRequestLocale } from 'next-intl/server';

import { DashboardOverview } from '@/features/admin/dashboard-overview';

export default async function AdminDashboardPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <DashboardOverview />;
}
