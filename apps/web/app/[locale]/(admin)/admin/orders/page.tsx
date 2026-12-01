import { setRequestLocale } from 'next-intl/server';

import { OrdersBoard } from '@/features/admin/orders-board';

export default async function AdminOrdersPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <OrdersBoard />;
}
