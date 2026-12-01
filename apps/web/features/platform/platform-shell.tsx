'use client';

import { useQuery } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, type ReactNode } from 'react';

import { Link, usePathname, useRouter } from '@/i18n/navigation';
import { fetchCurrentUser, fetchCsrfToken, getCsrfToken } from '@/lib/api-client';
import { queryKeys } from '@/lib/query-keys';
import { useAuthStore } from '@/stores/auth-store';
import { LogoutButton } from '@/features/auth/logout-button';
import { ErrorState } from '@/components/ui/error-state';
import { LoadingState } from '@/components/ui/loading-state';

const NAV_ITEMS = [
  { href: '/super-admin/restaurants', key: 'restaurants' as const },
  { href: '/super-admin/admins', key: 'admins' as const },
  { href: '/super-admin/plans', key: 'plans' as const },
] as const;

/**
 * Super Admin chrome for platform operators.
 */
export function PlatformShell({ children }: { children: ReactNode }) {
  const t = useTranslations('PlatformShell');
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  const setUser = useAuthStore((state) => state.setUser);
  const user = useAuthStore((state) => state.user);

  const meQuery = useQuery({
    queryKey: queryKeys.me,
    queryFn: async () => {
      if (!getCsrfToken()) {
        await fetchCsrfToken();
      }
      return fetchCurrentUser();
    },
    retry: false,
  });

  useEffect(() => {
    if (meQuery.data) {
      setUser(meQuery.data);
      if (
        meQuery.data.role !== 'SUPER_ADMIN' &&
        meQuery.data.role !== 'PLATFORM_SUPPORT'
      ) {
        router.replace('/admin/dashboard');
      }
    }
  }, [meQuery.data, router, setUser]);

  useEffect(() => {
    if (meQuery.isError) {
      router.replace(`/login?next=/${locale}/super-admin/restaurants`);
    }
  }, [locale, meQuery.isError, router]);

  if (meQuery.isLoading && !user) {
    return (
      <div className="admin-boot">
        <LoadingState label={t('booting')} />
      </div>
    );
  }

  if (meQuery.isError) {
    return (
      <div className="admin-boot">
        <ErrorState onRetry={() => void meQuery.refetch()} />
      </div>
    );
  }

  const activeUser = user ?? meQuery.data;

  return (
    <div className="admin-shell sidebar-open">
      <aside className="admin-sidebar">
        <div className="admin-brand-block">
          <p className="admin-brand">{t('title')}</p>
          <p className="muted admin-user">{activeUser?.fullName}</p>
        </div>
        <nav className="admin-nav" aria-label={t('navLabel')}>
          {NAV_ITEMS.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`admin-nav-link ${active ? 'is-active' : ''}`}
              >
                {t(`nav.${item.key}`)}
              </Link>
            );
          })}
        </nav>
        <div className="admin-sidebar-footer">
          <LogoutButton />
        </div>
      </aside>
      <div className="admin-main">
        <div className="admin-content">{children}</div>
      </div>
    </div>
  );
}
