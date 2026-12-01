import { healthResponseSchema, type HealthResponse } from '@restaurant-saas/shared';

import { getWebEnv } from './env';

/**
 * Performs a JSON GET against the NestJS API.
 *
 * @param path - Path relative to `NEXT_PUBLIC_API_BASE_URL`
 */
export async function apiGet<T>(path: string, init?: RequestInit): Promise<T> {
  const { NEXT_PUBLIC_API_BASE_URL } = getWebEnv();
  const response = await fetch(`${NEXT_PUBLIC_API_BASE_URL}${path}`, {
    ...init,
    headers: {
      Accept: 'application/json',
      ...(init?.headers ?? {}),
    },
    cache: 'no-store',
  });

  if (!response.ok) {
    throw new Error(`API request failed (${response.status}) for ${path}`);
  }

  return (await response.json()) as T;
}

/**
 * Fetches and validates the API health endpoint.
 */
export async function fetchApiHealth(): Promise<HealthResponse> {
  const payload = await apiGet<unknown>('/health');
  return healthResponseSchema.parse(payload);
}
