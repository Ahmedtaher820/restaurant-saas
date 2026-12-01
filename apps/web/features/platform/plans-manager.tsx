'use client';

import { BillingPeriod, FeatureCode, minorToAed } from '@restaurant-saas/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';

import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { LoadingState } from '@/components/ui/loading-state';
import { PageHeader } from '@/components/ui/page-header';
import { createPlan, fetchFeatureDefinitions, fetchPlans } from '@/lib/platform-api';
import { queryKeys } from '@/lib/query-keys';

/**
 * Super Admin subscription plan manager.
 */
export function PlatformPlansManager() {
  const t = useTranslations('PlatformPlans');
  const locale = useLocale() as 'ar' | 'en';
  const queryClient = useQueryClient();
  const [code, setCode] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [nameAr, setNameAr] = useState('');
  const [priceAed, setPriceAed] = useState(49);
  const [selectedFeatures, setSelectedFeatures] = useState<string[]>([
    FeatureCode.QR_ORDERING,
    FeatureCode.OFFERS,
  ]);
  const [error, setError] = useState<string | null>(null);

  const plansQuery = useQuery({
    queryKey: queryKeys.platformPlans,
    queryFn: fetchPlans,
  });
  const featuresQuery = useQuery({
    queryKey: queryKeys.platformFeatures,
    queryFn: fetchFeatureDefinitions,
  });

  const createMutation = useMutation({
    mutationFn: createPlan,
    onSuccess: async () => {
      setCode('');
      setNameEn('');
      setNameAr('');
      setError(null);
      await queryClient.invalidateQueries({ queryKey: queryKeys.platformPlans });
    },
    onError: (err: Error) => setError(err.message),
  });

  if (plansQuery.isLoading) {
    return <LoadingState label={t('loading')} />;
  }
  if (plansQuery.isError) {
    return <ErrorState onRetry={() => void plansQuery.refetch()} />;
  }

  const plans = plansQuery.data ?? [];
  const features = featuresQuery.data ?? [];

  return (
    <div className="admin-stack">
      <PageHeader title={t('title')} description={t('description')} />

      <form
        className="panel admin-form stack"
        onSubmit={(event) => {
          event.preventDefault();
          createMutation.mutate({
            code: code.toUpperCase(),
            nameI18n: { ar: nameAr || nameEn, en: nameEn || nameAr },
            priceMinor: Math.round(priceAed * 100),
            currency: 'AED',
            billingPeriod: BillingPeriod.MONTHLY,
            featureCodes: selectedFeatures,
            isActive: true,
          });
        }}
      >
        <h2>{t('createTitle')}</h2>
        <div className="form-grid">
          <label className="stack" style={{ gap: '0.35rem' }}>
            <span>{t('code')}</span>
            <input value={code} onChange={(event) => setCode(event.target.value)} required />
          </label>
          <label className="stack" style={{ gap: '0.35rem' }}>
            <span>{t('price')}</span>
            <input
              type="number"
              min={0}
              step="0.01"
              value={priceAed}
              onChange={(event) => setPriceAed(Number(event.target.value))}
            />
          </label>
          <label className="stack" style={{ gap: '0.35rem' }}>
            <span>{t('nameEn')}</span>
            <input value={nameEn} onChange={(event) => setNameEn(event.target.value)} required />
          </label>
          <label className="stack" style={{ gap: '0.35rem' }}>
            <span>{t('nameAr')}</span>
            <input value={nameAr} onChange={(event) => setNameAr(event.target.value)} required />
          </label>
        </div>
        <fieldset className="stack">
          <legend>{t('features')}</legend>
          {features.map((feature) => {
            const checked = selectedFeatures.includes(feature.code);
            return (
              <label key={feature.id}>
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() =>
                    setSelectedFeatures((current) =>
                      checked
                        ? current.filter((code) => code !== feature.code)
                        : [...current, feature.code],
                    )
                  }
                />{' '}
                {feature.code}
              </label>
            );
          })}
        </fieldset>
        {error ? <p className="form-error">{error}</p> : null}
        <button type="submit" className="button-primary" disabled={createMutation.isPending}>
          {t('create')}
        </button>
      </form>

      {plans.length === 0 ? (
        <EmptyState title={t('emptyTitle')} description={t('emptyBody')} />
      ) : (
        <ul className="orders-board">
          {plans.map((plan) => (
            <li key={plan.id} className="order-card">
              <header className="order-card-header">
                <div>
                  <h2>
                    {plan.code} — {plan.nameI18n[locale] || plan.nameI18n.en}
                  </h2>
                  <p className="muted">
                    {minorToAed(plan.priceMinor).toFixed(2)} {plan.currency} / {plan.billingPeriod}
                  </p>
                  <p className="muted">{plan.featureCodes.join(', ')}</p>
                </div>
                <span className={`order-status-pill ${plan.isActive ? 'status-accepted' : 'status-cancelled'}`}>
                  {plan.isActive ? t('active') : t('inactive')}
                </span>
              </header>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
