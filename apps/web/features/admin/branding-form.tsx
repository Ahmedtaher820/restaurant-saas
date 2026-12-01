'use client';

import {
  MediaPurpose,
  DEFAULT_BRANDING,
  brandingSettingsSchema,
  type RestaurantDto,
} from '@restaurant-saas/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';

import { ErrorState } from '@/components/ui/error-state';
import { LoadingState } from '@/components/ui/loading-state';
import { PageHeader } from '@/components/ui/page-header';
import { PermissionGate } from '@/components/ui/permission-gate';
import { MediaUploader } from '@/features/admin/media-uploader';
import { canManageRestaurant } from '@/lib/permissions';
import { queryKeys } from '@/lib/query-keys';
import { fetchRestaurantProfile, updateRestaurantBranding } from '@/lib/restaurant-api';
import { useAuthStore } from '@/stores/auth-store';

/**
 * Branding colors + logo/cover uploads.
 */
export function BrandingForm() {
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

  return <BrandingFields key={profileQuery.data.updatedAt} restaurant={profileQuery.data} />;
}

function BrandingFields({ restaurant }: { restaurant: RestaurantDto }) {
  const t = useTranslations('BrandingPage');
  const user = useAuthStore((state) => state.user);
  const canEdit = canManageRestaurant(user);
  const queryClient = useQueryClient();

  const initial = brandingSettingsSchema
    .catch(DEFAULT_BRANDING)
    .parse((restaurant.settings as { branding?: unknown }).branding);

  const [primaryColor, setPrimaryColor] = useState(initial.primaryColor);
  const [secondaryColor, setSecondaryColor] = useState(initial.secondaryColor);
  const [accentColor, setAccentColor] = useState(initial.accentColor);
  const [message, setMessage] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: updateRestaurantBranding,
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
    mutation.mutate({ primaryColor, secondaryColor, accentColor });
  }

  async function refresh() {
    await queryClient.invalidateQueries({ queryKey: queryKeys.restaurantProfile });
    await queryClient.invalidateQueries({ queryKey: queryKeys.dashboardOverview });
  }

  return (
    <div className="stack admin-stack">
      <PageHeader title={t('title')} description={t('description')} />

      <section className="media-grid">
        <div className="stack">
          <h2>{t('logo')}</h2>
          <MediaUploader
            purpose={MediaPurpose.LOGO}
            currentUrl={restaurant.logoUrl}
            disabled={!canEdit}
            onUploaded={() => void refresh()}
          />
        </div>
        <div className="stack">
          <h2>{t('cover')}</h2>
          <MediaUploader
            purpose={MediaPurpose.COVER}
            currentUrl={restaurant.coverUrl}
            disabled={!canEdit}
            onUploaded={() => void refresh()}
          />
        </div>
      </section>

      <form className="admin-form stack" onSubmit={onSubmit}>
        <div className="form-grid">
          <label className="stack">
            <span>{t('primary')}</span>
            <input
              type="color"
              value={primaryColor}
              disabled={!canEdit}
              onChange={(e) => setPrimaryColor(e.target.value.toUpperCase())}
            />
          </label>
          <label className="stack">
            <span>{t('secondary')}</span>
            <input
              type="color"
              value={secondaryColor}
              disabled={!canEdit}
              onChange={(e) => setSecondaryColor(e.target.value.toUpperCase())}
            />
          </label>
          <label className="stack">
            <span>{t('accent')}</span>
            <input
              type="color"
              value={accentColor}
              disabled={!canEdit}
              onChange={(e) => setAccentColor(e.target.value.toUpperCase())}
            />
          </label>
        </div>

        <div
          className="brand-swatch"
          style={{
            background: `linear-gradient(135deg, ${primaryColor}, ${secondaryColor})`,
            color: accentColor,
          }}
        >
          {t('preview')}
        </div>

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
