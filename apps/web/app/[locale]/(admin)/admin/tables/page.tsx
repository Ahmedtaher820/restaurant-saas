import { setRequestLocale } from 'next-intl/server';

import { TablesManager } from '@/features/admin/tables-manager';

export default async function AdminTablesPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <TablesManager />;
}
