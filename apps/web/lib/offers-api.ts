import {
  offerDtoSchema,
  type CreateOfferInput,
  type OfferDto,
  type UpdateOfferInput,
} from '@restaurant-saas/shared';
import { z } from 'zod';

import { apiRequest, fetchCsrfToken, getCsrfToken } from './api-client';

async function ensureCsrf(): Promise<void> {
  if (!getCsrfToken()) {
    await fetchCsrfToken();
  }
}

export async function fetchOffers(): Promise<OfferDto[]> {
  return z.array(offerDtoSchema).parse(await apiRequest<unknown>('/admin/offers'));
}

export async function createOffer(input: CreateOfferInput): Promise<OfferDto> {
  await ensureCsrf();
  return offerDtoSchema.parse(
    await apiRequest<unknown>('/admin/offers', {
      method: 'POST',
      csrf: true,
      body: JSON.stringify(input),
    }),
  );
}

export async function updateOffer(offerId: string, input: UpdateOfferInput): Promise<OfferDto> {
  await ensureCsrf();
  return offerDtoSchema.parse(
    await apiRequest<unknown>(`/admin/offers/${offerId}`, {
      method: 'PATCH',
      csrf: true,
      body: JSON.stringify(input),
    }),
  );
}

export async function activateOffer(offerId: string): Promise<OfferDto> {
  await ensureCsrf();
  return offerDtoSchema.parse(
    await apiRequest<unknown>(`/admin/offers/${offerId}/activate`, {
      method: 'POST',
      csrf: true,
    }),
  );
}

export async function deactivateOffer(offerId: string): Promise<OfferDto> {
  await ensureCsrf();
  return offerDtoSchema.parse(
    await apiRequest<unknown>(`/admin/offers/${offerId}/deactivate`, {
      method: 'POST',
      csrf: true,
    }),
  );
}
