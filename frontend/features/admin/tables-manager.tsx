'use client';

import type { DiningTableDto, QrTokenMintDto } from '@restaurant-saas/shared';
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
  createTable,
  deleteTable,
  fetchTables,
  regenerateTableQr,
  revokeTableQr,
  updateTable,
} from '@/lib/tables-api';
import { useAuthStore } from '@/stores/auth-store';

/**
 * Dining table CRUD with QR mint / regenerate / download.
 */
export function TablesManager() {
  const t = useTranslations('TablesPage');
  const locale = useLocale() as 'ar' | 'en';
  const user = useAuthStore((state) => state.user);
  const canEdit = canManageRestaurant(user);
  const queryClient = useQueryClient();
  const [message, setMessage] = useState<string | null>(null);
  const [latestQr, setLatestQr] = useState<QrTokenMintDto | null>(null);

  const tablesQuery = useQuery({
    queryKey: queryKeys.tables,
    queryFn: fetchTables,
  });

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: queryKeys.tables });
  };

  if (tablesQuery.isLoading) {
    return <LoadingState />;
  }
  if (tablesQuery.isError) {
    return <ErrorState onRetry={() => void tablesQuery.refetch()} />;
  }

  const tables = tablesQuery.data ?? [];

  return (
    <div className="stack admin-stack">
      <PageHeader title={t('title')} description={t('description')} />
      {message ? <p role="status">{message}</p> : null}

      {latestQr ? (
        <section className="menu-panel stack qr-download-panel">
          <h2>{t('qrReady')}</h2>
          <p className="muted">{t('qrReadyBody')}</p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={latestQr.qrPngDataUrl} alt="" className="qr-preview" />
          <p className="mono muted">{latestQr.publicUrl}</p>
          <a className="button-secondary" href={latestQr.qrPngDataUrl} download={`table-qr.png`}>
            {t('downloadQr')}
          </a>
        </section>
      ) : null}

      <section className="menu-panel stack">
        {tables.length === 0 ? (
          <EmptyState title={t('emptyTitle')} description={t('emptyBody')} />
        ) : (
          <ul className="product-list">
            {tables.map((table) => (
              <TableRow
                key={table.id}
                table={table}
                locale={locale}
                canEdit={canEdit}
                onMessage={setMessage}
                onQr={(qr) => {
                  setLatestQr(qr);
                  setMessage(t('qrRotated'));
                }}
                onChanged={invalidate}
              />
            ))}
          </ul>
        )}
      </section>

      <PermissionGate mode="manage" fallback={<p className="muted">{t('readOnly')}</p>}>
        <CreateTableForm
          onCreated={async (qr) => {
            setLatestQr(qr);
            setMessage(t('tableCreated'));
            await invalidate();
          }}
        />
      </PermissionGate>
    </div>
  );
}

function CreateTableForm({
  onCreated,
}: {
  onCreated: (qr: QrTokenMintDto) => Promise<void>;
}) {
  const t = useTranslations('TablesPage');
  const [code, setCode] = useState('');
  const [nameAr, setNameAr] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [seats, setSeats] = useState('4');

  const mutation = useMutation({
    mutationFn: createTable,
    onSuccess: async (result) => {
      setCode('');
      setNameAr('');
      setNameEn('');
      setSeats('4');
      await onCreated(result.qr);
    },
  });

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    mutation.mutate({
      code,
      nameI18n: nameAr || nameEn ? { ar: nameAr || nameEn, en: nameEn || nameAr } : undefined,
      seats: Number(seats) || undefined,
    });
  }

  return (
    <form className="admin-form stack" onSubmit={onSubmit}>
      <h2>{t('addTable')}</h2>
      <div className="form-grid">
        <label className="stack">
          <span>{t('code')}</span>
          <input value={code} onChange={(e) => setCode(e.target.value)} required />
        </label>
        <label className="stack">
          <span>{t('seats')}</span>
          <input
            type="number"
            min={1}
            value={seats}
            onChange={(e) => setSeats(e.target.value)}
          />
        </label>
        <label className="stack">
          <span>{t('nameAr')}</span>
          <input value={nameAr} onChange={(e) => setNameAr(e.target.value)} />
        </label>
        <label className="stack">
          <span>{t('nameEn')}</span>
          <input value={nameEn} onChange={(e) => setNameEn(e.target.value)} />
        </label>
      </div>
      <button type="submit" disabled={mutation.isPending}>
        {mutation.isPending ? t('saving') : t('create')}
      </button>
      {mutation.isError ? (
        <p role="alert">{mutation.error instanceof Error ? mutation.error.message : t('error')}</p>
      ) : null}
    </form>
  );
}

function TableRow({
  table,
  locale,
  canEdit,
  onMessage,
  onQr,
  onChanged,
}: {
  table: DiningTableDto;
  locale: 'ar' | 'en';
  canEdit: boolean;
  onMessage: (value: string) => void;
  onQr: (qr: QrTokenMintDto) => void;
  onChanged: () => Promise<void>;
}) {
  const t = useTranslations('TablesPage');
  const name = table.nameI18n?.[locale] || table.nameI18n?.en || table.code;

  return (
    <li className="product-row table-row">
      <div className="stack" style={{ gap: '0.25rem' }}>
        <strong>
          {table.code} · {name}
        </strong>
        <span className="muted">
          {table.seats ? t('seatsCount', { count: table.seats }) : t('seatsUnknown')}
          {' · '}
          {table.isActive ? t('active') : t('inactive')}
          {' · '}
          {table.activeQrStatus ? t('qrStatus', { status: table.activeQrStatus }) : t('noQr')}
        </span>
      </div>
      {canEdit ? (
        <div className="menu-item-actions">
          <button
            type="button"
            className="button-ghost"
            onClick={() =>
              void updateTable(table.id, { isActive: !table.isActive })
                .then(async () => {
                  onMessage(table.isActive ? t('deactivated') : t('activated'));
                  await onChanged();
                })
                .catch((error: Error) => onMessage(error.message))
            }
          >
            {table.isActive ? t('deactivate') : t('activate')}
          </button>
          <button
            type="button"
            className="button-ghost"
            onClick={() =>
              void regenerateTableQr(table.id)
                .then(async (qr) => {
                  onQr(qr);
                  await onChanged();
                })
                .catch((error: Error) => onMessage(error.message))
            }
          >
            {t('regenerateQr')}
          </button>
          <button
            type="button"
            className="button-ghost"
            onClick={() =>
              void revokeTableQr(table.id)
                .then(async () => {
                  onMessage(t('qrRevoked'));
                  await onChanged();
                })
                .catch((error: Error) => onMessage(error.message))
            }
          >
            {t('revokeQr')}
          </button>
          <button
            type="button"
            className="button-ghost"
            onClick={() =>
              void deleteTable(table.id)
                .then(async () => {
                  onMessage(t('deleted'));
                  await onChanged();
                })
                .catch((error: Error) => onMessage(error.message))
            }
          >
            {t('delete')}
          </button>
        </div>
      ) : null}
    </li>
  );
}
