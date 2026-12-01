import {
  authSessionResponseSchema,
  authUserSchema,
  csrfResponseSchema,
  healthResponseSchema,
  type AuthSessionResponse,
  type AuthUser,
  type HealthResponse,
} from '@restaurant-saas/shared';

import { getWebEnv } from './env';

let memoryCsrfToken: string | null = null;

/**
 * Stores the CSRF token in memory only (never localStorage).
 */
export function setCsrfToken(token: string | null): void {
  memoryCsrfToken = token;
}

/**
 * Returns the in-memory CSRF token if present.
 */
export function getCsrfToken(): string | null {
  return memoryCsrfToken;
}

function apiBase(): string {
  return getWebEnv().NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, '');
}

/**
 * Low-level JSON request helper with credentials + CSRF header support.
 */
export async function apiRequest<T>(
  path: string,
  init: RequestInit & { csrf?: boolean } = {},
): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('Accept', 'application/json');
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (init.csrf) {
    if (!memoryCsrfToken) {
      throw new Error('CSRF token is not initialized');
    }
    headers.set('X-CSRF-Token', memoryCsrfToken);
  }

  const response = await fetch(`${apiBase()}${path}`, {
    ...init,
    headers,
    credentials: 'include',
    cache: 'no-store',
  });

  if (!response.ok) {
    let message = `API request failed (${response.status}) for ${path}`;
    try {
      const payload = (await response.json()) as { message?: string; code?: string };
      if (payload.message) {
        message = payload.message;
      }
    } catch {
      // ignore JSON parse errors
    }
    throw new Error(message);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

/**
 * Bootstraps a CSRF token via double-submit cookie + response body.
 */
export async function fetchCsrfToken(): Promise<string> {
  const payload = csrfResponseSchema.parse(await apiRequest<unknown>('/auth/csrf'));
  setCsrfToken(payload.csrfToken);
  return payload.csrfToken;
}

/**
 * Fetches and validates the API health endpoint.
 */
export async function fetchApiHealth(): Promise<HealthResponse> {
  const payload = await apiRequest<unknown>('/health');
  return healthResponseSchema.parse(payload);
}

/**
 * Logs in with email/password and stores CSRF in memory.
 */
export async function loginRequest(email: string, password: string): Promise<AuthSessionResponse> {
  if (!memoryCsrfToken) {
    await fetchCsrfToken();
  }
  const payload = await apiRequest<unknown>('/auth/login', {
    method: 'POST',
    csrf: true,
    body: JSON.stringify({ email, password }),
  });
  const parsed = authSessionResponseSchema.parse(payload);
  setCsrfToken(parsed.csrfToken);
  return parsed;
}

/**
 * Logs out and clears the in-memory CSRF token.
 */
export async function logoutRequest(): Promise<void> {
  if (!memoryCsrfToken) {
    await fetchCsrfToken();
  }
  await apiRequest<void>('/auth/logout', {
    method: 'POST',
    csrf: true,
  });
  setCsrfToken(null);
}

/**
 * Loads the current user using the httpOnly access cookie.
 */
export async function fetchCurrentUser(): Promise<AuthUser> {
  const payload = await apiRequest<unknown>('/auth/me');
  return authUserSchema.parse(payload);
}

/**
 * Rotates refresh/access cookies.
 */
export async function refreshSessionRequest(): Promise<AuthSessionResponse> {
  if (!memoryCsrfToken) {
    await fetchCsrfToken();
  }
  const payload = await apiRequest<unknown>('/auth/refresh', {
    method: 'POST',
    csrf: true,
  });
  const parsed = authSessionResponseSchema.parse(payload);
  setCsrfToken(parsed.csrfToken);
  return parsed;
}
