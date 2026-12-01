'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { ErrorState } from '@/components/ui/error-state';
import { LoadingState } from '@/components/ui/loading-state';
import { PermissionGate } from '@/components/ui/permission-gate';
import { uploadMediaBytes } from '@/lib/restaurant-api';
import {
  confirmMenuImportFile,
  createMenuImport,
  fetchMenuImport,
  listMenuImports,
  presignMenuImportFile,
  publishMenuImport,
  retryMenuImport,
  updateMenuImportDraftProduct,
} from '@/lib/menu-import-api';
import { queryKeys } from '@/lib/query-keys';

async function sha256Hex(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Admin UI for AI menu import: category-scoped photo upload → draft review → publish.
 */
export function MenuImportManager() {
  const t = useTranslations('MenuImportPage');
  const queryClient = useQueryClient();
  const [activeImportId, setActiveImportId] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [forcedCategoryName, setForcedCategoryName] = useState('');
  const [createError, setCreateError] = useState<string | null>(null);

  const listQuery = useQuery({
    queryKey: queryKeys.menuImports,
    queryFn: listMenuImports,
  });

  const detailQuery = useQuery({
    queryKey: queryKeys.menuImport(activeImportId ?? 'none'),
    queryFn: () => fetchMenuImport(activeImportId!),
    enabled: Boolean(activeImportId),
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      if (!status) return false;
      return status === 'QUEUED' || status === 'PROCESSING' ? 2000 : false;
    },
  });

  const createMutation = useMutation({
    mutationFn: (categoryName: string) =>
      createMenuImport({
        options: {
          translateMissing: true,
          detectProductImages: true,
          forcedCategoryName: categoryName,
        },
      }),
    onSuccess: async (created) => {
      setActiveImportId(created.id);
      setCreateError(null);
      await queryClient.invalidateQueries({ queryKey: queryKeys.menuImports });
    },
  });

  const retryMutation = useMutation({
    mutationFn: () => retryMenuImport(activeImportId!),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.menuImport(activeImportId!) });
    },
  });

  const publishMutation = useMutation({
    mutationFn: () =>
      publishMenuImport(activeImportId!, {
        approvedOnly: true,
        publishAsUnavailable: true,
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.menuImport(activeImportId!) });
      await queryClient.invalidateQueries({ queryKey: queryKeys.categories });
      await queryClient.invalidateQueries({ queryKey: queryKeys.products() });
    },
  });

  if (listQuery.isLoading) {
    return <LoadingState label={t('loading')} />;
  }
  if (listQuery.isError) {
    return <ErrorState onRetry={() => void listQuery.refetch()} />;
  }

  const active = detailQuery.data;

  return (
    <div className="stack admin-page">
      <header className="stack" style={{ gap: '0.35rem' }}>
        <h1>{t('title')}</h1>
        <p className="muted">{t('description')}</p>
      </header>

      <PermissionGate mode="manage">
        <div className="panel stack">
          <label className="stack">
            <span>{t('categoryName')}</span>
            <input
              value={forcedCategoryName}
              onChange={(event) => setForcedCategoryName(event.target.value)}
              placeholder="المشروبات"
            />
            <span className="muted">{t('categoryNameHint')}</span>
          </label>
          <button
            type="button"
            onClick={() => {
              const name = forcedCategoryName.trim();
              if (!name) {
                setCreateError(t('categoryNameRequired'));
                return;
              }
              createMutation.mutate(name);
            }}
            disabled={createMutation.isPending}
          >
            {t('startImport')}
          </button>
          {createError ? <p className="error-text">{createError}</p> : null}
        </div>
      </PermissionGate>

      <section className="panel stack">
        <h2>{t('imports')}</h2>
        <ul className="stack" style={{ listStyle: 'none', padding: 0, margin: 0, gap: '0.5rem' }}>
          {(listQuery.data ?? []).map((item) => (
            <li key={item.id}>
              <button
                type="button"
                className={`button-ghost ${activeImportId === item.id ? 'is-active' : ''}`}
                onClick={() => setActiveImportId(item.id)}
              >
                {item.id.slice(0, 8)} · {item.status} · {new Date(item.createdAt).toLocaleString()}
                {item.options.forcedCategoryName
                  ? ` · ${item.options.forcedCategoryName}`
                  : ''}
              </button>
            </li>
          ))}
        </ul>
      </section>

      {activeImportId && detailQuery.isLoading ? <LoadingState label={t('loadingDetail')} /> : null}
      {active ? (
        <section className="panel stack">
          <header className="stack" style={{ gap: '0.25rem' }}>
            <h2>{t('detailTitle')}</h2>
            <p className="muted">
              {t('status')}: {active.status}
              {active.options.forcedCategoryName
                ? ` · ${active.options.forcedCategoryName}`
                : ''}
            </p>
            <p className="muted">
              {t('progress', {
                filesDone: active.progress.filesDone,
                filesTotal: active.progress.filesTotal,
                pagesDone: active.progress.pagesDone,
                pagesTotal: active.progress.pagesTotal,
                filesFailed: active.progress.filesFailed,
                pagesFailed: active.progress.pagesFailed,
              })}
            </p>
          </header>

          <PermissionGate mode="manage">
            <label className="stack" style={{ gap: '0.35rem' }}>
              <span>{t('uploadLabel')}</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,application/pdf"
                multiple
                onChange={async (event) => {
                  const files = [...(event.target.files ?? [])];
                  setUploadError(null);
                  try {
                    for (const file of files) {
                      const presign = await presignMenuImportFile(active.id, {
                        mimeType: file.type as 'image/png',
                        byteSize: file.size,
                        fileName: file.name,
                      });
                      await uploadMediaBytes(presign, file);
                      const hash = await sha256Hex(file);
                      await confirmMenuImportFile(active.id, {
                        objectKey: presign.objectKey,
                        mimeType: file.type as 'image/png',
                        byteSize: file.size,
                        fileName: file.name,
                        contentHash: hash,
                      });
                    }
                    await queryClient.invalidateQueries({
                      queryKey: queryKeys.menuImport(active.id),
                    });
                  } catch (error) {
                    setUploadError(error instanceof Error ? error.message : t('uploadFailed'));
                  } finally {
                    event.target.value = '';
                  }
                }}
              />
            </label>
            {uploadError ? <p className="error-text">{uploadError}</p> : null}
            <div className="row" style={{ gap: '0.75rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="button-secondary"
                onClick={() => retryMutation.mutate()}
                disabled={retryMutation.isPending}
              >
                {t('retryFailed')}
              </button>
              <button
                type="button"
                onClick={() => publishMutation.mutate()}
                disabled={publishMutation.isPending}
              >
                {t('publishApproved')}
              </button>
            </div>
            {publishMutation.isError ? (
              <p className="error-text">
                {publishMutation.error instanceof Error
                  ? publishMutation.error.message
                  : t('publishFailed')}
              </p>
            ) : null}
          </PermissionGate>

          <div className="stack">
            <h3>{t('files')}</h3>
            {active.files.map((file) => (
              <div key={file.id} className="muted">
                {file.fileName} · {file.status}
                {file.errorMessage ? ` · ${file.errorMessage}` : ''}
              </div>
            ))}
          </div>

          <div className="stack">
            <h3>{t('draftProducts')}</h3>
            {active.draftProducts.map((product) => (
              <article key={product.id} className="panel stack" style={{ gap: '0.45rem' }}>
                <strong>
                  {product.nameI18n.en} / {product.nameI18n.ar}
                </strong>
                <p className="muted">
                  {product.priceMinor === null
                    ? t('missingPrice')
                    : `${(product.priceMinor / 100).toFixed(2)} ${product.currency ?? 'AED'}`}
                  {product.incomplete ? ` · ${t('incomplete')}` : ''}
                  {product.status === 'SKIPPED_DUPLICATE' ? ` · ${t('duplicate')}` : ''}
                </p>
                <p className="muted">{t('confidence')}: {JSON.stringify(product.fieldConfidences)}</p>
                <PermissionGate mode="manage">
                  <label className="stack" style={{ gap: '0.25rem' }}>
                    <span>{t('moveDraftCategory')}</span>
                    <select
                      value={product.draftCategoryId ?? ''}
                      onChange={(event) => {
                        const draftCategoryId = event.target.value || null;
                        void updateMenuImportDraftProduct(active.id, product.id, {
                          draftCategoryId,
                        }).then(() =>
                          queryClient.invalidateQueries({
                            queryKey: queryKeys.menuImport(active.id),
                          }),
                        );
                      }}
                    >
                      <option value="">—</option>
                      {active.draftCategories.map((category) => (
                        <option key={category.id} value={category.id}>
                          {category.nameI18n.ar || category.nameI18n.en}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="row" style={{ gap: '0.5rem', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="button-secondary"
                      onClick={() =>
                        void updateMenuImportDraftProduct(active.id, product.id, {
                          status: 'APPROVED',
                          nameI18n: product.nameI18n,
                          priceMinor: product.priceMinor,
                          currency: product.currency,
                        }).then(() =>
                          queryClient.invalidateQueries({
                            queryKey: queryKeys.menuImport(active.id),
                          }),
                        )
                      }
                    >
                      {t('approve')}
                    </button>
                    <button
                      type="button"
                      className="button-ghost"
                      onClick={() =>
                        void updateMenuImportDraftProduct(active.id, product.id, {
                          status: 'REJECTED',
                        }).then(() =>
                          queryClient.invalidateQueries({
                            queryKey: queryKeys.menuImport(active.id),
                          }),
                        )
                      }
                    >
                      {t('reject')}
                    </button>
                  </div>
                </PermissionGate>
              </article>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
