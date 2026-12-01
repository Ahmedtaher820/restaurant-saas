import {
  diningTableSchema,
  diningTableWithQrSchema,
  qrTokenMetaSchema,
  qrTokenMintSchema,
  qrValidateResponseSchema,
  type CreateDiningTableInput,
  type DiningTableDto,
  type DiningTableWithQrDto,
  type QrTokenMetaDto,
  type QrTokenMintDto,
  type QrValidateResponse,
  type UpdateDiningTableInput,
} from '@restaurant-saas/shared';
import { z } from 'zod';

import { apiRequest, fetchCsrfToken, getCsrfToken } from './api-client';

async function ensureCsrf(): Promise<void> {
  if (!getCsrfToken()) {
    await fetchCsrfToken();
  }
}

/**
 * Lists dining tables for the active restaurant.
 */
export async function fetchTables(): Promise<DiningTableDto[]> {
  return z.array(diningTableSchema).parse(await apiRequest<unknown>('/admin/tables'));
}

/**
 * Creates a table and receives a one-time QR mint payload.
 */
export async function createTable(
  input: CreateDiningTableInput,
): Promise<DiningTableWithQrDto> {
  await ensureCsrf();
  return diningTableWithQrSchema.parse(
    await apiRequest<unknown>('/admin/tables', {
      method: 'POST',
      csrf: true,
      body: JSON.stringify(input),
    }),
  );
}

/**
 * Updates a dining table.
 */
export async function updateTable(
  tableId: string,
  input: UpdateDiningTableInput,
): Promise<DiningTableDto> {
  await ensureCsrf();
  return diningTableSchema.parse(
    await apiRequest<unknown>(`/admin/tables/${tableId}`, {
      method: 'PATCH',
      csrf: true,
      body: JSON.stringify(input),
    }),
  );
}

/**
 * Soft-deletes a table.
 */
export async function deleteTable(tableId: string): Promise<void> {
  await ensureCsrf();
  await apiRequest<void>(`/admin/tables/${tableId}`, {
    method: 'DELETE',
    csrf: true,
  });
}

/**
 * Regenerates the table QR (previous token rotated).
 */
export async function regenerateTableQr(tableId: string): Promise<QrTokenMintDto> {
  await ensureCsrf();
  return qrTokenMintSchema.parse(
    await apiRequest<unknown>(`/admin/tables/${tableId}/qr/regenerate`, {
      method: 'POST',
      csrf: true,
    }),
  );
}

/**
 * Revokes the active QR without minting a replacement.
 */
export async function revokeTableQr(tableId: string): Promise<QrTokenMetaDto | null> {
  await ensureCsrf();
  const payload = await apiRequest<unknown>(`/admin/tables/${tableId}/qr/revoke`, {
    method: 'POST',
    csrf: true,
  });
  if (payload == null) {
    return null;
  }
  return qrTokenMetaSchema.parse(payload);
}

/**
 * Public QR validation — resolves restaurant/table from the opaque token only.
 */
export async function validateQrToken(token: string): Promise<QrValidateResponse> {
  return qrValidateResponseSchema.parse(
    await apiRequest<unknown>('/public/qr/validate', {
      method: 'POST',
      body: JSON.stringify({ token }),
    }),
  );
}
