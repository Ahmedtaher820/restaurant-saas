'use client';

import { MediaPurpose, type CategoryDto, type ProductDto } from '@restaurant-saas/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';

import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { LoadingState } from '@/components/ui/loading-state';
import { PageHeader } from '@/components/ui/page-header';
import { PermissionGate } from '@/components/ui/permission-gate';
import { canManageRestaurant } from '@/lib/permissions';
import { queryKeys } from '@/lib/query-keys';
import {
  attachProductImage,
  createCategory,
  createProduct,
  deleteCategory,
  deleteProduct,
  fetchCategories,
  fetchProducts,
  reorderCategories,
  updateCategory,
  updateProduct,
} from '@/lib/menu-api';
import {
  confirmMedia,
  presignMedia,
  uploadMediaBytes,
} from '@/lib/restaurant-api';
import { useAuthStore } from '@/stores/auth-store';

/**
 * Dynamic category + product management for the active restaurant.
 */
export function MenuManager() {
  const t = useTranslations('MenuPage');
  const locale = useLocale() as 'ar' | 'en';
  const user = useAuthStore((state) => state.user);
  const canEdit = canManageRestaurant(user);
  const queryClient = useQueryClient();

  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const categoriesQuery = useQuery({
    queryKey: queryKeys.categories,
    queryFn: fetchCategories,
  });

  const categories = categoriesQuery.data ?? [];
  const activeCategory =
    categories.find((category) => category.id === selectedCategoryId) ?? categories[0] ?? null;
  const activeCategoryId = activeCategory?.id ?? null;

  const productsQuery = useQuery({
    queryKey: queryKeys.products(activeCategoryId),
    queryFn: () => fetchProducts(activeCategoryId ?? undefined),
    enabled: Boolean(activeCategoryId),
  });

  const invalidateMenu = async () => {
    await queryClient.invalidateQueries({ queryKey: queryKeys.categories });
    await queryClient.invalidateQueries({ queryKey: ['admin', 'products'] });
  };

  if (categoriesQuery.isLoading) {
    return <LoadingState />;
  }

  if (categoriesQuery.isError) {
    return <ErrorState onRetry={() => void categoriesQuery.refetch()} />;
  }

  return (
    <div className="stack admin-stack">
      <PageHeader title={t('title')} description={t('description')} />
      {message ? <p role="status">{message}</p> : null}

      <div className="menu-layout">
        <section className="menu-panel stack">
          <div className="menu-panel-head">
            <h2>{t('categories')}</h2>
          </div>

          {categories.length === 0 ? (
            <EmptyState title={t('noCategories')} description={t('noCategoriesBody')} />
          ) : (
            <ul className="menu-list">
              {categories.map((category, index) => (
                <li key={category.id}>
                  <button
                    type="button"
                    className={`menu-list-item ${activeCategoryId === category.id ? 'is-active' : ''}`}
                    onClick={() => setSelectedCategoryId(category.id)}
                  >
                    <span>
                      {category.nameI18n[locale] || category.nameI18n.en}
                      {!category.isActive ? ` (${t('inactive')})` : ''}
                    </span>
                    <span className="muted">{category.productCount ?? 0}</span>
                  </button>
                  <PermissionGate mode="manage">
                    <div className="menu-item-actions">
                      <button
                        type="button"
                        className="button-ghost"
                        disabled={index === 0}
                        onClick={() =>
                          void moveCategory(categories, category.id, -1, async (orderedIds) => {
                            await reorderCategories({ orderedIds });
                            await invalidateMenu();
                          })
                        }
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        className="button-ghost"
                        disabled={index === categories.length - 1}
                        onClick={() =>
                          void moveCategory(categories, category.id, 1, async (orderedIds) => {
                            await reorderCategories({ orderedIds });
                            await invalidateMenu();
                          })
                        }
                      >
                        ↓
                      </button>
                      <button
                        type="button"
                        className="button-ghost"
                        onClick={() =>
                          void updateCategory(category.id, { isActive: !category.isActive }).then(
                            async () => {
                              setMessage(t('categoryUpdated'));
                              await invalidateMenu();
                            },
                          )
                        }
                      >
                        {category.isActive ? t('deactivate') : t('activate')}
                      </button>
                      <button
                        type="button"
                        className="button-ghost"
                        onClick={() =>
                          void deleteCategory(category.id)
                            .then(async () => {
                              if (selectedCategoryId === category.id) {
                                setSelectedCategoryId(null);
                              }
                              setMessage(t('categoryDeleted'));
                              await invalidateMenu();
                            })
                            .catch((error: Error) => setMessage(error.message))
                        }
                      >
                        {t('delete')}
                      </button>
                    </div>
                  </PermissionGate>
                </li>
              ))}
            </ul>
          )}

          <PermissionGate mode="manage" fallback={<p className="muted">{t('readOnly')}</p>}>
            <CategoryCreateForm
              onCreated={async (category) => {
                setSelectedCategoryId(category.id);
                setMessage(t('categoryCreated'));
                await invalidateMenu();
              }}
            />
          </PermissionGate>
        </section>

        <section className="menu-panel stack">
          <div className="menu-panel-head">
            <h2>{t('products')}</h2>
            {activeCategory ? (
              <p className="muted">
                {activeCategory.nameI18n[locale] || activeCategory.nameI18n.en}
              </p>
            ) : null}
          </div>

          {!activeCategoryId ? (
            <EmptyState title={t('pickCategory')} description={t('pickCategoryBody')} />
          ) : productsQuery.isLoading ? (
            <LoadingState />
          ) : productsQuery.isError ? (
            <ErrorState onRetry={() => void productsQuery.refetch()} />
          ) : (productsQuery.data ?? []).length === 0 ? (
            <EmptyState title={t('noProducts')} description={t('noProductsBody')} />
          ) : (
            <ul className="product-list">
              {(productsQuery.data ?? []).map((product) => (
                <ProductRow
                  key={product.id}
                  product={product}
                  categories={categories}
                  locale={locale}
                  canEdit={canEdit}
                  onChanged={async (text) => {
                    setMessage(text);
                    await invalidateMenu();
                  }}
                />
              ))}
            </ul>
          )}

          {activeCategoryId ? (
            <PermissionGate mode="manage">
              <ProductCreateForm
                categoryId={activeCategoryId}
                onCreated={async () => {
                  setMessage(t('productCreated'));
                  await invalidateMenu();
                }}
              />
            </PermissionGate>
          ) : null}
        </section>
      </div>
    </div>
  );
}

function CategoryCreateForm({
  onCreated,
}: {
  onCreated: (category: CategoryDto) => Promise<void>;
}) {
  const t = useTranslations('MenuPage');
  const [nameAr, setNameAr] = useState('');
  const [nameEn, setNameEn] = useState('');

  const mutation = useMutation({
    mutationFn: createCategory,
    onSuccess: async (category) => {
      setNameAr('');
      setNameEn('');
      await onCreated(category);
    },
  });

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    mutation.mutate({ nameI18n: { ar: nameAr, en: nameEn } });
  }

  return (
    <form className="stack compact-form" onSubmit={onSubmit}>
      <h3>{t('addCategory')}</h3>
      <label className="stack">
        <span>{t('nameAr')}</span>
        <input value={nameAr} onChange={(e) => setNameAr(e.target.value)} required />
      </label>
      <label className="stack">
        <span>{t('nameEn')}</span>
        <input value={nameEn} onChange={(e) => setNameEn(e.target.value)} required />
      </label>
      <button type="submit" disabled={mutation.isPending}>
        {mutation.isPending ? t('saving') : t('createCategory')}
      </button>
      {mutation.isError ? (
        <p role="alert">{mutation.error instanceof Error ? mutation.error.message : t('error')}</p>
      ) : null}
    </form>
  );
}

function ProductCreateForm({
  categoryId,
  onCreated,
}: {
  categoryId: string;
  onCreated: () => Promise<void>;
}) {
  const t = useTranslations('MenuPage');
  const [nameAr, setNameAr] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [descriptionAr, setDescriptionAr] = useState('');
  const [descriptionEn, setDescriptionEn] = useState('');
  const [priceAed, setPriceAed] = useState('10');

  const mutation = useMutation({
    mutationFn: createProduct,
    onSuccess: async () => {
      setNameAr('');
      setNameEn('');
      setDescriptionAr('');
      setDescriptionEn('');
      setPriceAed('10');
      await onCreated();
    },
  });

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    mutation.mutate({
      categoryId,
      nameI18n: { ar: nameAr, en: nameEn },
      descriptionI18n:
        descriptionAr || descriptionEn
          ? { ar: descriptionAr || nameAr, en: descriptionEn || nameEn }
          : undefined,
      priceAed: Number(priceAed),
    });
  }

  return (
    <form className="stack compact-form" onSubmit={onSubmit}>
      <h3>{t('addProduct')}</h3>
      <div className="form-grid">
        <label className="stack">
          <span>{t('nameAr')}</span>
          <input value={nameAr} onChange={(e) => setNameAr(e.target.value)} required />
        </label>
        <label className="stack">
          <span>{t('nameEn')}</span>
          <input value={nameEn} onChange={(e) => setNameEn(e.target.value)} required />
        </label>
        <label className="stack">
          <span>{t('descriptionAr')}</span>
          <textarea value={descriptionAr} onChange={(e) => setDescriptionAr(e.target.value)} rows={2} />
        </label>
        <label className="stack">
          <span>{t('descriptionEn')}</span>
          <textarea value={descriptionEn} onChange={(e) => setDescriptionEn(e.target.value)} rows={2} />
        </label>
        <label className="stack">
          <span>{t('priceAed')}</span>
          <input
            type="number"
            min="0.01"
            step="0.01"
            value={priceAed}
            onChange={(e) => setPriceAed(e.target.value)}
            required
          />
        </label>
      </div>
      <button type="submit" disabled={mutation.isPending}>
        {mutation.isPending ? t('saving') : t('createProduct')}
      </button>
      {mutation.isError ? (
        <p role="alert">{mutation.error instanceof Error ? mutation.error.message : t('error')}</p>
      ) : null}
    </form>
  );
}

function ProductRow({
  product,
  categories,
  locale,
  canEdit,
  onChanged,
}: {
  product: ProductDto;
  categories: CategoryDto[];
  locale: 'ar' | 'en';
  canEdit: boolean;
  onChanged: (message: string) => Promise<void>;
}) {
  const t = useTranslations('MenuPage');
  const [uploading, setUploading] = useState(false);
  const [moving, setMoving] = useState(false);

  async function onUpload(file: File) {
    setUploading(true);
    try {
      const presign = await presignMedia({
        purpose: MediaPurpose.PRODUCT,
        mimeType: file.type as 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif',
        byteSize: file.size,
        fileName: file.name,
      });
      await uploadMediaBytes(presign, file);
      const asset = await confirmMedia({
        objectKey: presign.objectKey,
        purpose: MediaPurpose.PRODUCT,
        mimeType: file.type as 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif',
        byteSize: file.size,
      });
      await attachProductImage(product.id, { mediaAssetId: asset.id });
      await onChanged(t('imageAttached'));
    } finally {
      setUploading(false);
    }
  }

  return (
    <li className="product-row">
      {product.imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={toBrowserMediaUrl(product.imageUrl)} alt="" className="product-thumb" />
      ) : (
        <div className="product-thumb placeholder" />
      )}
      <div className="stack" style={{ gap: '0.35rem' }}>
        <strong>{product.nameI18n[locale] || product.nameI18n.en}</strong>
        <span className="muted">
          {product.priceAed.toFixed(2)} {product.currency}
          {!product.isAvailable ? ` · ${t('unavailable')}` : ''}
        </span>
        {product.descriptionI18n ? (
          <span className="muted">
            {product.descriptionI18n[locale] || product.descriptionI18n.en}
          </span>
        ) : null}
      </div>
      {canEdit ? (
        <div className="menu-item-actions">
          <label className="stack" style={{ gap: '0.25rem', minWidth: '11rem' }}>
            <span className="muted">{t('moveToCategory')}</span>
            <select
              value={product.categoryId}
              disabled={moving}
              onChange={(event) => {
                const nextCategoryId = event.target.value;
                if (nextCategoryId === product.categoryId) {
                  return;
                }
                setMoving(true);
                void updateProduct(product.id, { categoryId: nextCategoryId })
                  .then(() => onChanged(t('productMoved')))
                  .catch((error: Error) => onChanged(error.message))
                  .finally(() => setMoving(false));
              }}
            >
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.nameI18n[locale] || category.nameI18n.en}
                </option>
              ))}
            </select>
          </label>
          <label className={`file-picker ${uploading ? 'is-disabled' : ''}`}>
            <span>{uploading ? t('uploading') : t('uploadImage')}</span>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              disabled={uploading}
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (file) void onUpload(file).catch((error: Error) => onChanged(error.message));
              }}
            />
          </label>
          <button
            type="button"
            className="button-ghost"
            onClick={() =>
              void updateProduct(product.id, { isAvailable: !product.isAvailable }).then(() =>
                onChanged(t('productUpdated')),
              )
            }
          >
            {product.isAvailable ? t('deactivate') : t('activate')}
          </button>
          <button
            type="button"
            className="button-ghost"
            onClick={() =>
              void deleteProduct(product.id)
                .then(() => onChanged(t('productDeleted')))
                .catch((error: Error) => onChanged(error.message))
            }
          >
            {t('delete')}
          </button>
        </div>
      ) : null}
    </li>
  );
}

async function moveCategory(
  categories: CategoryDto[],
  categoryId: string,
  delta: -1 | 1,
  commit: (orderedIds: string[]) => Promise<void>,
) {
  const ids = categories.map((category) => category.id);
  const index = ids.indexOf(categoryId);
  const target = index + delta;
  if (index < 0 || target < 0 || target >= ids.length) {
    return;
  }
  const next = [...ids];
  const [removed] = next.splice(index, 1);
  if (!removed) return;
  next.splice(target, 0, removed);
  await commit(next);
}

function toBrowserMediaUrl(url: string): string {
  try {
    const parsed = new URL(url);
    if (parsed.pathname.includes('/public/media/')) {
      return `/backend${parsed.pathname.replace(/^\/api\/v1/, '')}${parsed.search}`;
    }
  } catch {
    // fall through
  }
  return url;
}
