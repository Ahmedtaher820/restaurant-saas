'use client';

import type { RestaurantDto } from '@restaurant-saas/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';

import { ErrorState } from '@/components/ui/error-state';
import { LoadingState } from '@/components/ui/loading-state';
import { PageHeader } from '@/components/ui/page-header';
import { PermissionGate } from '@/components/ui/permission-gate';
import { canManageRestaurant } from '@/lib/permissions';
import { queryKeys } from '@/lib/query-keys';
import { fetchRestaurantProfile, updateRestaurantProfile } from '@/lib/restaurant-api';
import { useAuthStore } from '@/stores/auth-store';

/**
 * Restaurant profile editor (names, timezone, currency, description).
 */
export function RestaurantProfileForm() {
  const profileQuery = useQuery({
    queryKey: queryKeys.restaurantProfile,
    queryFn: fetchRestaurantProfile,
  });

  if (profileQuery.isLoading) {
    return <LoadingState />;
  }

  if (profileQuery.isError || !profileQuery.data) {
    return <ErrorState onRetry={() => void profileQuery.refetch()} />;
  }

  return (
    <RestaurantProfileFields
      key={profileQuery.data.updatedAt}
      restaurant={profileQuery.data}
    />
  );
}

function RestaurantProfileFields({ restaurant }: { restaurant: RestaurantDto }) {
  const t = useTranslations('ProfilePage');
  const user = useAuthStore((state) => state.user);
  const canEdit = canManageRestaurant(user);
  const queryClient = useQueryClient();

  const [nameAr, setNameAr] = useState(restaurant.nameI18n.ar);
  const [nameEn, setNameEn] = useState(restaurant.nameI18n.en);
  const [descriptionAr, setDescriptionAr] = useState(restaurant.descriptionI18n?.ar ?? '');
  const [descriptionEn, setDescriptionEn] = useState(restaurant.descriptionI18n?.en ?? '');
  const [timezone, setTimezone] = useState(restaurant.timezone);
  const [currency, setCurrency] = useState(restaurant.currency);
  const [message, setMessage] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: updateRestaurantProfile,
    onSuccess: async () => {
      setMessage(t('saved'));
      await queryClient.invalidateQueries({ queryKey: queryKeys.restaurantProfile });
      await queryClient.invalidateQueries({ queryKey: queryKeys.dashboardOverview });
    },
    onError: (error: Error) => setMessage(error.message),
  });

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    setMessage(null);
    mutation.mutate({
      nameI18n: { ar: nameAr, en: nameEn },
      descriptionI18n:
        descriptionAr || descriptionEn
          ? { ar: descriptionAr || nameAr, en: descriptionEn || nameEn }
          : null,
      timezone,
      currency,
    });
  }

  return (
    <div className="stack admin-stack">
      <PageHeader title={t('title')} description={t('description')} />

      <form className="admin-form stack" onSubmit={onSubmit}>
        <div className="form-grid">
          <label className="stack">
            <span>{t('nameAr')}</span>
            <input value={nameAr} disabled={!canEdit} onChange={(e) => setNameAr(e.target.value)} required />
          </label>
          <label className="stack">
            <span>{t('nameEn')}</span>
            <input value={nameEn} disabled={!canEdit} onChange={(e) => setNameEn(e.target.value)} required />
          </label>
          <label className="stack">
            <span>{t('descriptionAr')}</span>
            <textarea
              value={descriptionAr}
              disabled={!canEdit}
              onChange={(e) => setDescriptionAr(e.target.value)}
              rows={3}
            />
          </label>
          <label className="stack">
            <span>{t('descriptionEn')}</span>
            <textarea
              value={descriptionEn}
              disabled={!canEdit}
              onChange={(e) => setDescriptionEn(e.target.value)}
              rows={3}
            />
          </label>
          <label className="stack">
            <span>{t('timezone')}</span>
            <input value={timezone} disabled={!canEdit} onChange={(e) => setTimezone(e.target.value)} required />
          </label>
          <label className="stack">
            <span>{t('currency')}</span>
            <input
              value={currency}
              disabled={!canEdit}
              onChange={(e) => setCurrency(e.target.value.toUpperCase())}
              maxLength={3}
              required
            />
          </label>
        </div>

        <p className="muted">
          {t('slugLabel')}: <strong>{restaurant.slug}</strong>
        </p>

        <PermissionGate mode="manage" fallback={<p className="muted">{t('readOnly')}</p>}>
          <button type="submit" disabled={mutation.isPending}>
            {mutation.isPending ? t('saving') : t('save')}
          </button>
        </PermissionGate>

        {message ? <p role="status">{message}</p> : null}
      </form>
    </div>
  );
}
