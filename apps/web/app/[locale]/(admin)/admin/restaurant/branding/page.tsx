import { setRequestLocale } from 'next-intl/server';

import { BrandingForm } from '@/features/admin/branding-form';

export default async function RestaurantBrandingPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <BrandingForm />;
}
