'use client';

import { ORDER_STATUS_TRANSITIONS, minorToAed, type OrderStatus } from '@restaurant-saas/shared';
import { useQuery } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';

import { ErrorState } from '@/components/ui/error-state';
import { LoadingState } from '@/components/ui/loading-state';
import { trackOrder } from '@/lib/orders-api';
import { queryKeys } from '@/lib/query-keys';

interface OrderTrackingProps {
  trackingToken: string;
}

const TERMINAL: OrderStatus[] = ['COMPLETED', 'CANCELLED', 'REJECTED'];

/**
 * Customer order confirmation + live status (poll fallback when idle).
 */
export function OrderTracking({ trackingToken }: OrderTrackingProps) {
  const t = useTranslations('OrderTracking');
  const locale = useLocale() as 'ar' | 'en';
  const [pollMs, setPollMs] = useState(4000);

  const orderQuery = useQuery({
    queryKey: queryKeys.trackOrder(trackingToken),
    queryFn: () => trackOrder(trackingToken),
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      if (status && TERMINAL.includes(status)) {
        return false;
      }
      return pollMs;
    },
  });

  useEffect(() => {
    const onOnline = () => setPollMs(4000);
    const onOffline = () => setPollMs(12_000);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  if (orderQuery.isLoading) {
    return <LoadingState label={t('loading')} />;
  }

  if (orderQuery.isError || !orderQuery.data) {
    return <ErrorState onRetry={() => void orderQuery.refetch()} />;
  }

  const order = orderQuery.data;
  const nextHints = ORDER_STATUS_TRANSITIONS[order.status] ?? [];

  return (
    <main className="order-track">
      <header className="order-track-hero">
        <p className="eyebrow">{t('confirmed')}</p>
        <h1>
          {t('orderNumber', { code: order.publicCode })}
        </h1>
        <p>{t('tableLabel', { code: order.tableCode })}</p>
        <p className={`order-status-pill status-${order.status.toLowerCase()}`}>
          {t(`status.${order.status}`)}
        </p>
      </header>

      <section className="panel order-track-panel">
        <h2>{t('items')}</h2>
        <ul className="order-item-list">
          {order.items.map((item) => (
            <li key={item.id}>
              <span>
                {item.quantity}× {item.nameI18n[locale] || item.nameI18n.en}
              </span>
              <strong>
                {minorToAed(item.lineTotalMinor).toFixed(2)} {order.currency}
              </strong>
            </li>
          ))}
        </ul>
        <p className="cart-total">
          {t('total')}: {minorToAed(order.totalMinor).toFixed(2)} {order.currency}
        </p>
        {order.notes ? (
          <p className="muted">
            {t('notes')}: {order.notes}
          </p>
        ) : null}
        {nextHints.length > 0 ? (
          <p className="muted">{t('watching')}</p>
        ) : (
          <p className="muted">{t('final')}</p>
        )}
      </section>
    </main>
  );
}
