'use client';

import {
  ORDER_STATUS_TRANSITIONS,
  OrderStatus,
  minorToAed,
  type OrderDto,
} from '@restaurant-saas/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';

import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { LoadingState } from '@/components/ui/loading-state';
import { PageHeader } from '@/components/ui/page-header';
import { fetchAdminOrders, updateOrderStatus } from '@/lib/orders-api';
import {
  connectOrdersRealtime,
  playOrderNotificationSound,
  type OrdersRealtimeStatus,
} from '@/lib/orders-realtime';
import { queryKeys } from '@/lib/query-keys';
import { useAuthStore } from '@/stores/auth-store';

/**
 * Live restaurant orders board with Socket.IO + polling fallback.
 */
export function OrdersBoard() {
  const t = useTranslations('OrdersPage');
  const locale = useLocale() as 'ar' | 'en';
  const queryClient = useQueryClient();
  const restaurantId = useAuthStore((state) => state.user?.restaurantId ?? null);
  const [filter, setFilter] = useState<string>('all');
  const [realtimeStatus, setRealtimeStatus] = useState<OrdersRealtimeStatus>('connecting');
  const seenCreated = useRef(new Set<string>());

  const pollMs = realtimeStatus === 'connected' ? 20_000 : 4000;

  const ordersQuery = useQuery({
    queryKey: queryKeys.adminOrders(filter === 'all' ? null : filter),
    queryFn: () => fetchAdminOrders(filter === 'all' ? undefined : filter),
    refetchInterval: pollMs,
  });

  useEffect(() => {
    if (!restaurantId) {
      return;
    }
    return connectOrdersRealtime(restaurantId, {
      onStatus: setRealtimeStatus,
      onEvent: (event) => {
        if (event.eventType === 'order.created' && !seenCreated.current.has(event.orderId)) {
          seenCreated.current.add(event.orderId);
          playOrderNotificationSound();
        }
        void queryClient.invalidateQueries({ queryKey: ['admin', 'orders'] });
      },
    });
  }, [queryClient, restaurantId]);

  const statusMutation = useMutation({
    mutationFn: ({
      orderId,
      status,
    }: {
      orderId: string;
      status: OrderStatus;
    }) => updateOrderStatus(orderId, { status }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'orders'] });
    },
  });

  if (ordersQuery.isLoading) {
    return <LoadingState label={t('loading')} />;
  }

  if (ordersQuery.isError) {
    return <ErrorState onRetry={() => void ordersQuery.refetch()} />;
  }

  const orders = ordersQuery.data ?? [];

  return (
    <div className="admin-stack">
      <PageHeader title={t('title')} description={t('description')} />

      <div className="orders-toolbar">
        <label>
          <span className="sr-only">{t('filter')}</span>
          <select value={filter} onChange={(event) => setFilter(event.target.value)}>
            <option value="all">{t('filterAll')}</option>
            {Object.values(OrderStatus).map((status) => (
              <option key={status} value={status}>
                {t(`status.${status}`)}
              </option>
            ))}
          </select>
        </label>
        <p className={`realtime-pill realtime-${realtimeStatus}`}>
          {t(`realtime.${realtimeStatus}`)}
        </p>
      </div>

      {orders.length === 0 ? (
        <EmptyState title={t('emptyTitle')} description={t('emptyBody')} />
      ) : (
        <ul className="orders-board">
          {orders.map((order) => (
            <li key={order.id} className="order-card">
              <OrderCard
                order={order}
                locale={locale}
                busy={statusMutation.isPending}
                onTransition={(status) =>
                  statusMutation.mutate({ orderId: order.id, status })
                }
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function OrderCard({
  order,
  locale,
  busy,
  onTransition,
}: {
  order: OrderDto;
  locale: 'ar' | 'en';
  busy: boolean;
  onTransition: (status: OrderStatus) => void;
}) {
  const t = useTranslations('OrdersPage');
  const transitions = ORDER_STATUS_TRANSITIONS[order.status] ?? [];

  return (
    <article>
      <header className="order-card-header">
        <div>
          <h2>
            #{order.publicCode} · {t('tableLabel', { code: order.tableCode })}
          </h2>
          <p className="muted">
            {new Date(order.placedAt).toLocaleString(locale === 'ar' ? 'ar-AE' : 'en-AE')}
          </p>
        </div>
        <span className={`order-status-pill status-${order.status.toLowerCase()}`}>
          {t(`status.${order.status}`)}
        </span>
      </header>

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

      {transitions.length > 0 ? (
        <div className="order-actions">
          {transitions.map((status) => (
            <button
              key={status}
              type="button"
              className={
                status === OrderStatus.ACCEPTED || status === OrderStatus.READY
                  ? 'button-primary'
                  : status === OrderStatus.REJECTED || status === OrderStatus.CANCELLED
                    ? 'button-danger'
                    : 'button-secondary'
              }
              disabled={busy}
              onClick={() => onTransition(status)}
            >
              {t(`actions.${status}`)}
            </button>
          ))}
        </div>
      ) : null}
    </article>
  );
}
