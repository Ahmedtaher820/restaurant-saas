'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';

import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { LoadingState } from '@/components/ui/loading-state';
import { PageHeader } from '@/components/ui/page-header';
import {
  assignRestaurantSubscription,
  fetchFeatureDefinitions,
  fetchPlans,
  fetchPlatformRestaurants,
  fetchRestaurantSubscription,
  setRestaurantActivation,
  setRestaurantFeatureOverrides,
} from '@/lib/platform-api';
import { queryKeys } from '@/lib/query-keys';

/**
 * Super Admin restaurant list with activation, plan assign, and feature overrides.
 */
export function PlatformRestaurantsManager() {
  const t = useTranslations('PlatformRestaurants');
  const locale = useLocale() as 'ar' | 'en';
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [planId, setPlanId] = useState('');

  const restaurantsQuery = useQuery({
    queryKey: queryKeys.platformRestaurants,
    queryFn: fetchPlatformRestaurants,
  });
  const plansQuery = useQuery({
    queryKey: queryKeys.platformPlans,
    queryFn: fetchPlans,
  });
  const featuresQuery = useQuery({
    queryKey: queryKeys.platformFeatures,
    queryFn: fetchFeatureDefinitions,
  });
  const subscriptionQuery = useQuery({
    queryKey: ['platform', 'subscription', selectedId],
    queryFn: () => fetchRestaurantSubscription(selectedId!),
    enabled: Boolean(selectedId),
  });

  const activationMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      setRestaurantActivation(id, isActive),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.platformRestaurants });
    },
  });

  const assignMutation = useMutation({
    mutationFn: () =>
      assignRestaurantSubscription(selectedId!, {
        planId,
        status: 'ACTIVE',
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ['platform', 'subscription', selectedId],
      });
    },
  });

  const overrideMutation = useMutation({
    mutationFn: ({ code, enabled }: { code: string; enabled: boolean }) =>
      setRestaurantFeatureOverrides(selectedId!, {
        overrides: [{ featureCode: code, enabled }],
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ['platform', 'subscription', selectedId],
      });
    },
  });

  if (restaurantsQuery.isLoading) {
    return <LoadingState label={t('loading')} />;
  }
  if (restaurantsQuery.isError) {
    return <ErrorState onRetry={() => void restaurantsQuery.refetch()} />;
  }

  const restaurants = restaurantsQuery.data ?? [];
  const plans = plansQuery.data ?? [];
  const features = featuresQuery.data ?? [];
  const subscription = subscriptionQuery.data;

  return (
    <div className="admin-stack">
      <PageHeader title={t('title')} description={t('description')} />

      {restaurants.length === 0 ? (
        <EmptyState title={t('emptyTitle')} description={t('emptyBody')} />
      ) : (
        <ul className="orders-board">
          {restaurants.map((restaurant) => {
            const name = restaurant.nameI18n[locale] || restaurant.nameI18n.en;
            const selected = selectedId === restaurant.id;
            return (
              <li key={restaurant.id} className="order-card">
                <header className="order-card-header">
                  <div>
                    <h2>
                      {name} <span className="muted">({restaurant.slug})</span>
                    </h2>
                    <p className="muted">
                      {restaurant.isActive ? t('active') : t('inactive')} · {restaurant.currency}
                    </p>
                  </div>
                  <div className="order-actions">
                    <button
                      type="button"
                      className="button-secondary"
                      onClick={() => setSelectedId(selected ? null : restaurant.id)}
                    >
                      {selected ? t('hideDetails') : t('manage')}
                    </button>
                    <button
                      type="button"
                      className={restaurant.isActive ? 'button-danger' : 'button-primary'}
                      disabled={activationMutation.isPending}
                      onClick={() =>
                        activationMutation.mutate({
                          id: restaurant.id,
                          isActive: !restaurant.isActive,
                        })
                      }
                    >
                      {restaurant.isActive ? t('deactivate') : t('activate')}
                    </button>
                  </div>
                </header>

                {selected ? (
                  <div className="stack" style={{ marginTop: '0.85rem' }}>
                    <p className="muted">
                      {t('subscription')}:{' '}
                      {subscription
                        ? `${subscription.planCode} (${subscription.status})`
                        : t('noSubscription')}
                    </p>
                    <div className="form-grid">
                      <label className="stack" style={{ gap: '0.35rem' }}>
                        <span>{t('assignPlan')}</span>
                        <select value={planId} onChange={(event) => setPlanId(event.target.value)}>
                          <option value="">{t('pickPlan')}</option>
                          {plans.map((plan) => (
                            <option key={plan.id} value={plan.id}>
                              {plan.code} — {plan.nameI18n[locale] || plan.nameI18n.en}
                            </option>
                          ))}
                        </select>
                      </label>
                      <button
                        type="button"
                        className="button-primary"
                        disabled={!planId || assignMutation.isPending}
                        onClick={() => assignMutation.mutate()}
                      >
                        {t('savePlan')}
                      </button>
                    </div>
                    <div className="stack">
                      <strong>{t('features')}</strong>
                      {features.map((feature) => {
                        const enabled = subscription?.featureCodes.includes(feature.code) ?? false;
                        return (
                          <label key={feature.id} className="cart-line">
                            <span>
                              {feature.code}
                              <span className="muted"> — {feature.description}</span>
                            </span>
                            <button
                              type="button"
                              className="button-secondary"
                              disabled={overrideMutation.isPending}
                              onClick={() =>
                                overrideMutation.mutate({
                                  code: feature.code,
                                  enabled: !enabled,
                                })
                              }
                            >
                              {enabled ? t('disable') : t('enable')}
                            </button>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
