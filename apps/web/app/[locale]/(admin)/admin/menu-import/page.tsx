import { setRequestLocale } from 'next-intl/server';

import { MenuImportManager } from '@/features/admin/menu-import-manager';

/**
 * AI-powered menu importer admin page.
 */
export default async function MenuImportPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <MenuImportManager />;
}
