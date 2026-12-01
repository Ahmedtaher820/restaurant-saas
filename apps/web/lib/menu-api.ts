import {
  categorySchema,
  productSchema,
  type AttachProductImageInput,
  type CategoryDto,
  type CreateCategoryInput,
  type CreateProductInput,
  type ProductDto,
  type ReorderCategoriesInput,
  type UpdateCategoryInput,
  type UpdateProductInput,
} from '@restaurant-saas/shared';
import { z } from 'zod';

import { apiRequest, fetchCsrfToken, getCsrfToken } from './api-client';

async function ensureCsrf(): Promise<void> {
  if (!getCsrfToken()) {
    await fetchCsrfToken();
  }
}

/**
 * Lists categories for the active restaurant membership.
 */
export async function fetchCategories(): Promise<CategoryDto[]> {
  const payload = await apiRequest<unknown>('/admin/categories');
  return z.array(categorySchema).parse(payload);
}

/**
 * Creates a category.
 */
export async function createCategory(input: CreateCategoryInput): Promise<CategoryDto> {
  await ensureCsrf();
  return categorySchema.parse(
    await apiRequest<unknown>('/admin/categories', {
      method: 'POST',
      csrf: true,
      body: JSON.stringify(input),
    }),
  );
}

/**
 * Updates a category.
 */
export async function updateCategory(
  categoryId: string,
  input: UpdateCategoryInput,
): Promise<CategoryDto> {
  await ensureCsrf();
  return categorySchema.parse(
    await apiRequest<unknown>(`/admin/categories/${categoryId}`, {
      method: 'PATCH',
      csrf: true,
      body: JSON.stringify(input),
    }),
  );
}

/**
 * Soft-deletes a category.
 */
export async function deleteCategory(categoryId: string): Promise<void> {
  await ensureCsrf();
  await apiRequest<void>(`/admin/categories/${categoryId}`, {
    method: 'DELETE',
    csrf: true,
  });
}

/**
 * Reorders categories.
 */
export async function reorderCategories(
  input: ReorderCategoriesInput,
): Promise<CategoryDto[]> {
  await ensureCsrf();
  return z.array(categorySchema).parse(
    await apiRequest<unknown>('/admin/categories/reorder', {
      method: 'PUT',
      csrf: true,
      body: JSON.stringify(input),
    }),
  );
}

/**
 * Lists products, optionally filtered by category.
 */
export async function fetchProducts(categoryId?: string): Promise<ProductDto[]> {
  const query = categoryId ? `?categoryId=${encodeURIComponent(categoryId)}` : '';
  return z.array(productSchema).parse(await apiRequest<unknown>(`/admin/products${query}`));
}

/**
 * Creates a product with AED pricing.
 */
export async function createProduct(input: CreateProductInput): Promise<ProductDto> {
  await ensureCsrf();
  return productSchema.parse(
    await apiRequest<unknown>('/admin/products', {
      method: 'POST',
      csrf: true,
      body: JSON.stringify(input),
    }),
  );
}

/**
 * Updates a product.
 */
export async function updateProduct(
  productId: string,
  input: UpdateProductInput,
): Promise<ProductDto> {
  await ensureCsrf();
  return productSchema.parse(
    await apiRequest<unknown>(`/admin/products/${productId}`, {
      method: 'PATCH',
      csrf: true,
      body: JSON.stringify(input),
    }),
  );
}

/**
 * Soft-deletes a product.
 */
export async function deleteProduct(productId: string): Promise<void> {
  await ensureCsrf();
  await apiRequest<void>(`/admin/products/${productId}`, {
    method: 'DELETE',
    csrf: true,
  });
}

/**
 * Attaches a confirmed PRODUCT media asset.
 */
export async function attachProductImage(
  productId: string,
  input: AttachProductImageInput,
): Promise<ProductDto> {
  await ensureCsrf();
  return productSchema.parse(
    await apiRequest<unknown>(`/admin/products/${productId}/image`, {
      method: 'POST',
      csrf: true,
      body: JSON.stringify(input),
    }),
  );
}
