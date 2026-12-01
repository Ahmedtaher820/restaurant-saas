import { setRequestLocale } from 'next-intl/server';

import { MenuManager } from '@/features/admin/menu-manager';

export default async function AdminMenuPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <MenuManager />;
}
