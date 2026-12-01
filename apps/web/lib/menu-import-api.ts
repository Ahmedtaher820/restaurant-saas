import {
  createMenuImportSchema,
  menuImportConfirmFileSchema,
  menuImportDtoSchema,
  menuImportPresignSchema,
  mediaPresignResponseSchema,
  publishMenuImportSchema,
  updateDraftCategorySchema,
  updateDraftProductSchema,
  type CreateMenuImportInput,
  type MenuImportConfirmFileInput,
  type MenuImportDto,
  type MenuImportPresignInput,
  type MediaPresignResponse,
  type PublishMenuImportInput,
  type UpdateDraftCategoryInput,
  type UpdateDraftProductInput,
} from '@restaurant-saas/shared';

import { apiRequest, fetchCsrfToken, getCsrfToken } from './api-client';

async function ensureCsrf(): Promise<void> {
  if (!getCsrfToken()) {
    await fetchCsrfToken();
  }
}

export async function createMenuImport(
  input: CreateMenuImportInput = {},
): Promise<MenuImportDto> {
  await ensureCsrf();
  return menuImportDtoSchema.parse(
    await apiRequest<unknown>('/admin/menu-imports', {
      method: 'POST',
      csrf: true,
      body: JSON.stringify(createMenuImportSchema.parse(input)),
    }),
  );
}

export async function listMenuImports(): Promise<MenuImportDto[]> {
  const rows = await apiRequest<unknown[]>('/admin/menu-imports');
  return rows.map((row) => menuImportDtoSchema.parse(row));
}

export async function fetchMenuImport(importId: string): Promise<MenuImportDto> {
  return menuImportDtoSchema.parse(
    await apiRequest<unknown>(`/admin/menu-imports/${importId}`),
  );
}

export async function presignMenuImportFile(
  importId: string,
  input: MenuImportPresignInput,
): Promise<MediaPresignResponse> {
  await ensureCsrf();
  return mediaPresignResponseSchema.parse(
    await apiRequest<unknown>(`/admin/menu-imports/${importId}/files/presign`, {
      method: 'POST',
      csrf: true,
      body: JSON.stringify(menuImportPresignSchema.parse(input)),
    }),
  );
}

export async function confirmMenuImportFile(
  importId: string,
  input: MenuImportConfirmFileInput,
): Promise<MenuImportDto> {
  await ensureCsrf();
  return menuImportDtoSchema.parse(
    await apiRequest<unknown>(`/admin/menu-imports/${importId}/files/confirm`, {
      method: 'POST',
      csrf: true,
      body: JSON.stringify(menuImportConfirmFileSchema.parse(input)),
    }),
  );
}

export async function retryMenuImport(importId: string): Promise<MenuImportDto> {
  await ensureCsrf();
  return menuImportDtoSchema.parse(
    await apiRequest<unknown>(`/admin/menu-imports/${importId}/retry`, {
      method: 'POST',
      csrf: true,
      body: JSON.stringify({}),
    }),
  );
}

export async function updateMenuImportDraftProduct(
  importId: string,
  productId: string,
  input: UpdateDraftProductInput,
): Promise<MenuImportDto> {
  await ensureCsrf();
  return menuImportDtoSchema.parse(
    await apiRequest<unknown>(
      `/admin/menu-imports/${importId}/draft-products/${productId}`,
      {
        method: 'PATCH',
        csrf: true,
        body: JSON.stringify(updateDraftProductSchema.parse(input)),
      },
    ),
  );
}

export async function updateMenuImportDraftCategory(
  importId: string,
  categoryId: string,
  input: UpdateDraftCategoryInput,
): Promise<MenuImportDto> {
  await ensureCsrf();
  return menuImportDtoSchema.parse(
    await apiRequest<unknown>(
      `/admin/menu-imports/${importId}/draft-categories/${categoryId}`,
      {
        method: 'PATCH',
        csrf: true,
        body: JSON.stringify(updateDraftCategorySchema.parse(input)),
      },
    ),
  );
}

export async function publishMenuImport(
  importId: string,
  input: PublishMenuImportInput = {},
): Promise<MenuImportDto> {
  await ensureCsrf();
  return menuImportDtoSchema.parse(
    await apiRequest<unknown>(`/admin/menu-imports/${importId}/publish`, {
      method: 'POST',
      csrf: true,
      body: JSON.stringify(publishMenuImportSchema.parse(input)),
    }),
  );
}
