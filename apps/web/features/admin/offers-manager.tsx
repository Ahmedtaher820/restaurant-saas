'use client';

import { DiscountType, OfferKind, minorToAed } from '@restaurant-saas/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';

import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { LoadingState } from '@/components/ui/loading-state';
import { PageHeader } from '@/components/ui/page-header';
import { activateOffer, createOffer, deactivateOffer, fetchOffers } from '@/lib/offers-api';
import { fetchProducts } from '@/lib/menu-api';
import { queryKeys } from '@/lib/query-keys';

/**
 * Restaurant admin offers manager (discount + combo).
 */
export function OffersManager() {
  const t = useTranslations('OffersPage');
  const locale = useLocale() as 'ar' | 'en';
  const queryClient = useQueryClient();
  const [kind, setKind] = useState<(typeof OfferKind)[keyof typeof OfferKind]>(
    OfferKind.DISCOUNT,
  );
  const [titleEn, setTitleEn] = useState('');
  const [titleAr, setTitleAr] = useState('');
  const [discountType, setDiscountType] = useState<(typeof DiscountType)[keyof typeof DiscountType]>(
    DiscountType.PERCENT,
  );
  const [discountValue, setDiscountValue] = useState(10);
  const [originalPriceAed, setOriginalPriceAed] = useState(50);
  const [discountedPriceAed, setDiscountedPriceAed] = useState(40);
  const [productA, setProductA] = useState('');
  const [productB, setProductB] = useState('');
  const [error, setError] = useState<string | null>(null);

  const offersQuery = useQuery({
    queryKey: queryKeys.offers,
    queryFn: fetchOffers,
  });
  const productsQuery = useQuery({
    queryKey: queryKeys.products(null),
    queryFn: () => fetchProducts(),
  });

  const createMutation = useMutation({
    mutationFn: createOffer,
    onSuccess: async () => {
      setTitleEn('');
      setTitleAr('');
      setError(null);
      await queryClient.invalidateQueries({ queryKey: queryKeys.offers });
    },
    onError: (err: Error) => setError(err.message),
  });

  const toggleMutation = useMutation({
    mutationFn: async ({ id, active }: { id: string; active: boolean }) =>
      active ? activateOffer(id) : deactivateOffer(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.offers });
    },
  });

  if (offersQuery.isLoading) {
    return <LoadingState label={t('loading')} />;
  }
  if (offersQuery.isError) {
    return <ErrorState onRetry={() => void offersQuery.refetch()} />;
  }

  const offers = offersQuery.data ?? [];
  const products = productsQuery.data ?? [];

  return (
    <div className="admin-stack">
      <PageHeader title={t('title')} description={t('description')} />

      <form
        className="panel admin-form stack"
        onSubmit={(event) => {
          event.preventDefault();
          const startsAt = new Date().toISOString();
          createMutation.mutate({
            kind,
            titleI18n: { ar: titleAr || titleEn, en: titleEn || titleAr },
            discountType:
              kind === OfferKind.COMBO ? DiscountType.FIXED_MINOR : discountType,
            discountValue:
              kind === OfferKind.COMBO
                ? Math.round((originalPriceAed - discountedPriceAed) * 100)
                : discountValue,
            originalPriceMinor:
              kind === OfferKind.COMBO ? Math.round(originalPriceAed * 100) : null,
            discountedPriceMinor:
              kind === OfferKind.COMBO ? Math.round(discountedPriceAed * 100) : null,
            startsAt,
            isActive: true,
            products:
              kind === OfferKind.COMBO && productA && productB
                ? [
                    { productId: productA, quantity: 1, sortOrder: 0 },
                    { productId: productB, quantity: 1, sortOrder: 1 },
                  ]
                : undefined,
          });
        }}
      >
        <h2>{t('createTitle')}</h2>
        <label className="stack" style={{ gap: '0.35rem' }}>
          <span>{t('kind')}</span>
          <select
            value={kind}
            onChange={(event) =>
              setKind(event.target.value as (typeof OfferKind)[keyof typeof OfferKind])
            }
          >
            <option value={OfferKind.DISCOUNT}>{t('kinds.DISCOUNT')}</option>
            <option value={OfferKind.COMBO}>{t('kinds.COMBO')}</option>
          </select>
        </label>
        <div className="form-grid">
          <label className="stack" style={{ gap: '0.35rem' }}>
            <span>{t('titleEn')}</span>
            <input value={titleEn} onChange={(event) => setTitleEn(event.target.value)} required />
          </label>
          <label className="stack" style={{ gap: '0.35rem' }}>
            <span>{t('titleAr')}</span>
            <input value={titleAr} onChange={(event) => setTitleAr(event.target.value)} required />
          </label>
        </div>

        {kind === OfferKind.DISCOUNT ? (
          <div className="form-grid">
            <label className="stack" style={{ gap: '0.35rem' }}>
              <span>{t('discountType')}</span>
              <select
                value={discountType}
                onChange={(event) =>
                  setDiscountType(
                    event.target.value as (typeof DiscountType)[keyof typeof DiscountType],
                  )
                }
              >
                <option value={DiscountType.PERCENT}>{t('percent')}</option>
                <option value={DiscountType.FIXED_MINOR}>{t('fixed')}</option>
              </select>
            </label>
            <label className="stack" style={{ gap: '0.35rem' }}>
              <span>{t('discountValue')}</span>
              <input
                type="number"
                min={1}
                value={discountValue}
                onChange={(event) => setDiscountValue(Number(event.target.value))}
                required
              />
            </label>
          </div>
        ) : (
          <>
            <div className="form-grid">
              <label className="stack" style={{ gap: '0.35rem' }}>
                <span>{t('originalPrice')}</span>
                <input
                  type="number"
                  min={0.01}
                  step="0.01"
                  value={originalPriceAed}
                  onChange={(event) => setOriginalPriceAed(Number(event.target.value))}
                />
              </label>
              <label className="stack" style={{ gap: '0.35rem' }}>
                <span>{t('discountedPrice')}</span>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={discountedPriceAed}
                  onChange={(event) => setDiscountedPriceAed(Number(event.target.value))}
                />
              </label>
            </div>
            <div className="form-grid">
              <label className="stack" style={{ gap: '0.35rem' }}>
                <span>{t('productA')}</span>
                <select value={productA} onChange={(event) => setProductA(event.target.value)} required>
                  <option value="">{t('pickProduct')}</option>
                  {products.map((product) => (
                    <option key={product.id} value={product.id}>
                      {product.nameI18n[locale] || product.nameI18n.en}
                    </option>
                  ))}
                </select>
              </label>
              <label className="stack" style={{ gap: '0.35rem' }}>
                <span>{t('productB')}</span>
                <select value={productB} onChange={(event) => setProductB(event.target.value)} required>
                  <option value="">{t('pickProduct')}</option>
                  {products.map((product) => (
                    <option key={product.id} value={product.id}>
                      {product.nameI18n[locale] || product.nameI18n.en}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </>
        )}

        {error ? <p className="form-error">{error}</p> : null}
        <button type="submit" className="button-primary" disabled={createMutation.isPending}>
          {t('create')}
        </button>
      </form>

      {offers.length === 0 ? (
        <EmptyState title={t('emptyTitle')} description={t('emptyBody')} />
      ) : (
        <ul className="orders-board">
          {offers.map((offer) => (
            <li key={offer.id} className="order-card">
              <header className="order-card-header">
                <div>
                  <h2>{offer.titleI18n[locale] || offer.titleI18n.en}</h2>
                  <p className="muted">
                    {t(`kinds.${offer.kind}`)} ·{' '}
                    {offer.kind === OfferKind.COMBO
                      ? `${minorToAed(offer.discountedPriceMinor ?? 0).toFixed(2)} / ${minorToAed(offer.originalPriceMinor ?? 0).toFixed(2)} AED`
                      : offer.discountType === DiscountType.PERCENT
                        ? `${offer.discountValue}%`
                        : `${minorToAed(offer.discountValue).toFixed(2)} AED`}
                  </p>
                </div>
                <span className={`order-status-pill ${offer.isActive ? 'status-accepted' : 'status-cancelled'}`}>
                  {offer.isActive ? t('active') : t('inactive')}
                </span>
              </header>
              <div className="order-actions">
                <button
                  type="button"
                  className="button-secondary"
                  disabled={toggleMutation.isPending}
                  onClick={() =>
                    toggleMutation.mutate({ id: offer.id, active: !offer.isActive })
                  }
                >
                  {offer.isActive ? t('deactivate') : t('activate')}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
