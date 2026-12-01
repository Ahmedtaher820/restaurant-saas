import { setRequestLocale } from 'next-intl/server';

import { OffersManager } from '@/features/admin/offers-manager';

export default async function AdminOffersPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <OffersManager />;
}
