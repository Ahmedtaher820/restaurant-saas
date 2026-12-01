import { setRequestLocale } from 'next-intl/server';

import { RestaurantProfileForm } from '@/features/admin/restaurant-profile-form';

export default async function RestaurantProfilePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <RestaurantProfileForm />;
}
