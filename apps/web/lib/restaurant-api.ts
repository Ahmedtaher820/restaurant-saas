import {
  dashboardOverviewSchema,
  mediaAssetSchema,
  mediaPresignResponseSchema,
  restaurantSchema,
  type AttachRestaurantMediaInput,
  type DashboardOverviewDto,
  type MediaAssetDto,
  type MediaConfirmRequest,
  type MediaPresignRequest,
  type MediaPresignResponse,
  type RestaurantDto,
  type UpdateBrandingInput,
  type UpdateLocaleSettingsInput,
  type UpdateRestaurantInput,
} from '@restaurant-saas/shared';

import { apiRequest, fetchCsrfToken, getCsrfToken } from './api-client';

async function ensureCsrf(): Promise<void> {
  if (!getCsrfToken()) {
    await fetchCsrfToken();
  }
}

/**
 * Loads the active restaurant profile for the authenticated membership.
 */
export async function fetchRestaurantProfile(): Promise<RestaurantDto> {
  return restaurantSchema.parse(await apiRequest<unknown>('/admin/restaurant'));
}

/**
 * Updates mutable restaurant profile fields.
 */
export async function updateRestaurantProfile(
  input: UpdateRestaurantInput,
): Promise<RestaurantDto> {
  await ensureCsrf();
  return restaurantSchema.parse(
    await apiRequest<unknown>('/admin/restaurant', {
      method: 'PATCH',
      csrf: true,
      body: JSON.stringify(input),
    }),
  );
}

/**
 * Updates branding colors.
 */
export async function updateRestaurantBranding(
  input: UpdateBrandingInput,
): Promise<RestaurantDto> {
  await ensureCsrf();
  return restaurantSchema.parse(
    await apiRequest<unknown>('/admin/restaurant/branding', {
      method: 'PATCH',
      csrf: true,
      body: JSON.stringify(input),
    }),
  );
}

/**
 * Updates Arabic/English locale preferences.
 */
export async function updateRestaurantLocales(
  input: UpdateLocaleSettingsInput,
): Promise<RestaurantDto> {
  await ensureCsrf();
  return restaurantSchema.parse(
    await apiRequest<unknown>('/admin/restaurant/locales', {
      method: 'PATCH',
      csrf: true,
      body: JSON.stringify(input),
    }),
  );
}

/**
 * Loads dashboard overview stats for the active restaurant.
 */
export async function fetchDashboardOverview(): Promise<DashboardOverviewDto> {
  return dashboardOverviewSchema.parse(
    await apiRequest<unknown>('/admin/dashboard/overview'),
  );
}

/**
 * Presigns a media upload for the active restaurant.
 */
export async function presignMedia(input: MediaPresignRequest): Promise<MediaPresignResponse> {
  await ensureCsrf();
  return mediaPresignResponseSchema.parse(
    await apiRequest<unknown>('/admin/media/presign', {
      method: 'POST',
      csrf: true,
      body: JSON.stringify(input),
    }),
  );
}

/**
 * Confirms an uploaded media object.
 */
export async function confirmMedia(input: MediaConfirmRequest): Promise<MediaAssetDto> {
  await ensureCsrf();
  return mediaAssetSchema.parse(
    await apiRequest<unknown>('/admin/media/confirm', {
      method: 'POST',
      csrf: true,
      body: JSON.stringify(input),
    }),
  );
}

/**
 * Attaches a logo media asset to the restaurant.
 */
export async function attachRestaurantLogo(
  input: AttachRestaurantMediaInput,
): Promise<RestaurantDto> {
  await ensureCsrf();
  return restaurantSchema.parse(
    await apiRequest<unknown>('/admin/restaurant/logo', {
      method: 'POST',
      csrf: true,
      body: JSON.stringify(input),
    }),
  );
}

/**
 * Attaches a cover media asset to the restaurant.
 */
export async function attachRestaurantCover(
  input: AttachRestaurantMediaInput,
): Promise<RestaurantDto> {
  await ensureCsrf();
  return restaurantSchema.parse(
    await apiRequest<unknown>('/admin/restaurant/cover', {
      method: 'POST',
      csrf: true,
      body: JSON.stringify(input),
    }),
  );
}

/**
 * Uploads a file using the local signed upload URL (or R2 PUT).
 */
export async function uploadMediaBytes(
  presign: MediaPresignResponse,
  file: File,
): Promise<void> {
  const headers = new Headers(presign.headers);
  if (presign.method === 'PUT') {
    const response = await fetch(
      presign.uploadUrl.startsWith('http')
        ? presign.uploadUrl
        : `/backend${presign.uploadUrl}`,
      {
        method: 'PUT',
        headers,
        body: file,
        credentials: 'include',
      },
    );
    if (!response.ok) {
      throw new Error(`Upload failed (${response.status})`);
    }
    return;
  }

  const form = new FormData();
  form.append('file', file);
  const response = await fetch(
    presign.uploadUrl.startsWith('http')
      ? presign.uploadUrl
      : `/backend${presign.uploadUrl}`,
    {
      method: 'POST',
      body: form,
      credentials: 'include',
      headers: getCsrfToken() ? { 'X-CSRF-Token': getCsrfToken()! } : undefined,
    },
  );
  if (!response.ok) {
    throw new Error(`Upload failed (${response.status})`);
  }
}
