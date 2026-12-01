'use client';

import { localeSettingsSchema, type RestaurantDto } from '@restaurant-saas/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';

import { ErrorState } from '@/components/ui/error-state';
import { LoadingState } from '@/components/ui/loading-state';
import { PageHeader } from '@/components/ui/page-header';
import { PermissionGate } from '@/components/ui/permission-gate';
import { canManageRestaurant } from '@/lib/permissions';
import { queryKeys } from '@/lib/query-keys';
import { fetchRestaurantProfile, updateRestaurantLocales } from '@/lib/restaurant-api';
import { useAuthStore } from '@/stores/auth-store';

/**
 * Arabic / English locale enablement and default locale.
 */
export function LocalesForm() {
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

  return <LocalesFields key={profileQuery.data.updatedAt} restaurant={profileQuery.data} />;
}

function LocalesFields({ restaurant }: { restaurant: RestaurantDto }) {
  const t = useTranslations('LocalesPage');
  const user = useAuthStore((state) => state.user);
  const canEdit = canManageRestaurant(user);
  const queryClient = useQueryClient();

  const locales = localeSettingsSchema
    .catch({ enabledLocales: ['ar', 'en'] as Array<'ar' | 'en'> })
    .parse((restaurant.settings as { locales?: unknown }).locales);

  const [defaultLocale, setDefaultLocale] = useState<'ar' | 'en'>(restaurant.defaultLocale);
  const [enabledAr, setEnabledAr] = useState(locales.enabledLocales.includes('ar'));
  const [enabledEn, setEnabledEn] = useState(locales.enabledLocales.includes('en'));
  const [message, setMessage] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: updateRestaurantLocales,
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
    const enabledLocales: Array<'ar' | 'en'> = [];
    if (enabledAr) enabledLocales.push('ar');
    if (enabledEn) enabledLocales.push('en');
    if (enabledLocales.length === 0) {
      setMessage(t('needOne'));
      return;
    }
    if (!enabledLocales.includes(defaultLocale)) {
      setMessage(t('defaultMustBeEnabled'));
      return;
    }
    mutation.mutate({ defaultLocale, enabledLocales });
  }

  return (
    <div className="stack admin-stack">
      <PageHeader title={t('title')} description={t('description')} />

      <form className="admin-form stack" onSubmit={onSubmit}>
        <fieldset className="stack" disabled={!canEdit}>
          <legend>{t('enabled')}</legend>
          <label className="check-row">
            <input type="checkbox" checked={enabledAr} onChange={(e) => setEnabledAr(e.target.checked)} />
            <span>{t('arabic')}</span>
          </label>
          <label className="check-row">
            <input type="checkbox" checked={enabledEn} onChange={(e) => setEnabledEn(e.target.checked)} />
            <span>{t('english')}</span>
          </label>
        </fieldset>

        <label className="stack">
          <span>{t('defaultLocale')}</span>
          <select
            value={defaultLocale}
            disabled={!canEdit}
            onChange={(e) => setDefaultLocale(e.target.value as 'ar' | 'en')}
          >
            <option value="ar">{t('arabic')}</option>
            <option value="en">{t('english')}</option>
          </select>
        </label>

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
