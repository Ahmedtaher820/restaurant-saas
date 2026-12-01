'use client';

import { UserRole } from '@restaurant-saas/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { LoadingState } from '@/components/ui/loading-state';
import { PageHeader } from '@/components/ui/page-header';
import {
  createPlatformUser,
  fetchPlatformUsers,
  updatePlatformUser,
} from '@/lib/platform-api';
import { queryKeys } from '@/lib/query-keys';

/**
 * Super Admin management of platform administrator accounts.
 */
export function PlatformAdminsManager() {
  const t = useTranslations('PlatformAdmins');
  const queryClient = useQueryClient();
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<typeof UserRole.PLATFORM_SUPPORT | typeof UserRole.SUPER_ADMIN>(
    UserRole.PLATFORM_SUPPORT,
  );
  const [error, setError] = useState<string | null>(null);

  const usersQuery = useQuery({
    queryKey: queryKeys.platformUsers,
    queryFn: fetchPlatformUsers,
  });

  const createMutation = useMutation({
    mutationFn: createPlatformUser,
    onSuccess: async () => {
      setEmail('');
      setFullName('');
      setPassword('');
      setError(null);
      await queryClient.invalidateQueries({ queryKey: queryKeys.platformUsers });
    },
    onError: (err: Error) => setError(err.message),
  });

  const toggleMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      updatePlatformUser(id, { isActive }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.platformUsers });
    },
  });

  if (usersQuery.isLoading) {
    return <LoadingState label={t('loading')} />;
  }
  if (usersQuery.isError) {
    return <ErrorState onRetry={() => void usersQuery.refetch()} />;
  }

  const users = usersQuery.data ?? [];

  return (
    <div className="admin-stack">
      <PageHeader title={t('title')} description={t('description')} />

      <form
        className="panel admin-form stack"
        onSubmit={(event) => {
          event.preventDefault();
          createMutation.mutate({ email, fullName, password, role });
        }}
      >
        <h2>{t('createTitle')}</h2>
        <div className="form-grid">
          <label className="stack" style={{ gap: '0.35rem' }}>
            <span>{t('fullName')}</span>
            <input value={fullName} onChange={(event) => setFullName(event.target.value)} required />
          </label>
          <label className="stack" style={{ gap: '0.35rem' }}>
            <span>{t('email')}</span>
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </label>
          <label className="stack" style={{ gap: '0.35rem' }}>
            <span>{t('password')}</span>
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              minLength={8}
              required
            />
          </label>
          <label className="stack" style={{ gap: '0.35rem' }}>
            <span>{t('role')}</span>
            <select
              value={role}
              onChange={(event) =>
                setRole(event.target.value as typeof role)
              }
            >
              <option value={UserRole.PLATFORM_SUPPORT}>PLATFORM_SUPPORT</option>
              <option value={UserRole.SUPER_ADMIN}>SUPER_ADMIN</option>
            </select>
          </label>
        </div>
        {error ? <p className="form-error">{error}</p> : null}
        <button type="submit" className="button-primary" disabled={createMutation.isPending}>
          {t('create')}
        </button>
      </form>

      {users.length === 0 ? (
        <EmptyState title={t('emptyTitle')} description={t('emptyBody')} />
      ) : (
        <ul className="orders-board">
          {users.map((user) => (
            <li key={user.id} className="order-card">
              <header className="order-card-header">
                <div>
                  <h2>{user.fullName}</h2>
                  <p className="muted">
                    {user.email} · {user.role}
                  </p>
                </div>
                <button
                  type="button"
                  className={user.isActive ? 'button-danger' : 'button-primary'}
                  disabled={toggleMutation.isPending}
                  onClick={() =>
                    toggleMutation.mutate({ id: user.id, isActive: !user.isActive })
                  }
                >
                  {user.isActive ? t('deactivate') : t('activate')}
                </button>
              </header>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
