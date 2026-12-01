import { setRequestLocale } from 'next-intl/server';

import { LocalesForm } from '@/features/admin/locales-form';

export default async function RestaurantLocalesPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <LocalesForm />;
}
