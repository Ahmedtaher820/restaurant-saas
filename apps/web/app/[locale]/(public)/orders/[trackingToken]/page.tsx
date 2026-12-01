import { setRequestLocale } from 'next-intl/server';

import { OrderTracking } from '@/features/public/order-tracking';

export default async function OrderTrackingPage({
  params,
}: {
  params: Promise<{ locale: string; trackingToken: string }>;
}) {
  const { locale, trackingToken } = await params;
  setRequestLocale(locale);
  return <OrderTracking trackingToken={trackingToken} />;
}
