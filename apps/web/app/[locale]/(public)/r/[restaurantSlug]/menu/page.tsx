import { setRequestLocale } from 'next-intl/server';

export default async function RestaurantMenuPage({
  params,
}: {
  params: Promise<{ locale: string; restaurantSlug: string }>;
}) {
  const { locale, restaurantSlug } = await params;
  setRequestLocale(locale);

  return (
    <div className="panel stack">
      <h1>Menu</h1>
      <p className="muted">Restaurant: {restaurantSlug}</p>
      <p className="muted">Public menu data arrives in Phase 3.</p>
    </div>
  );
}
