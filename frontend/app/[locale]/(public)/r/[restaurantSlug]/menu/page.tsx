import { setRequestLocale } from 'next-intl/server';

import { PublicMenuExperience } from '@/features/public/public-menu-experience';

/**
 * Restaurant-specific public menu URL.
 */
export default async function RestaurantMenuPage({
  params,
}: {
  params: Promise<{ locale: string; restaurantSlug: string }>;
}) {
  const { locale, restaurantSlug } = await params;
  setRequestLocale(locale);
  return <PublicMenuExperience restaurantSlug={restaurantSlug} />;
}
