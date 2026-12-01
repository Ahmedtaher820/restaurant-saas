'use client';

import { useQuery } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, type ReactNode } from 'react';

import { Link, usePathname, useRouter } from '@/i18n/navigation';
import { fetchCurrentUser, fetchCsrfToken, getCsrfToken } from '@/lib/api-client';
import { canViewAdmin } from '@/lib/permissions';
import { queryKeys } from '@/lib/query-keys';
import { useAuthStore } from '@/stores/auth-store';
import { useUiStore } from '@/stores/ui-store';
import { LogoutButton } from '@/features/auth/logout-button';
import { ErrorState } from '@/components/ui/error-state';
import { LoadingState } from '@/components/ui/loading-state';

const NAV_ITEMS = [
  { href: '/admin/dashboard', key: 'overview' as const },
  { href: '/admin/orders', key: 'orders' as const },
  { href: '/admin/offers', key: 'offers' as const },
  { href: '/admin/menu', key: 'menu' as const },
  { href: '/admin/menu-import', key: 'menuImport' as const },
  { href: '/admin/tables', key: 'tables' as const },
  { href: '/admin/restaurant', key: 'profile' as const },
  { href: '/admin/restaurant/branding', key: 'branding' as const },
  { href: '/admin/restaurant/locales', key: 'locales' as const },
] as const;

/**
 * Authenticated restaurant admin chrome with responsive sidebar navigation.
 */
export function AdminShell({ children }: { children: ReactNode }) {
  const t = useTranslations('AdminShell');
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  const setUser = useAuthStore((state) => state.setUser);
  const user = useAuthStore((state) => state.user);
  const sidebarOpen = useUiStore((state) => state.sidebarOpen);
  const setSidebarOpen = useUiStore((state) => state.setSidebarOpen);
  const toggleSidebar = useUiStore((state) => state.toggleSidebar);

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
      if (!canViewAdmin(meQuery.data)) {
        router.replace('/login');
      }
      if (
        meQuery.data.role === 'SUPER_ADMIN' ||
        meQuery.data.role === 'PLATFORM_SUPPORT'
      ) {
        router.replace('/super-admin/restaurants');
      }
    }
  }, [meQuery.data, router, setUser]);

  useEffect(() => {
    if (meQuery.isError) {
      router.replace(`/login?next=/${locale}/admin/dashboard`);
    }
  }, [locale, meQuery.isError, router]);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 900px)');
    const sync = () => {
      if (mq.matches) {
        setSidebarOpen(false);
      }
    };
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, [setSidebarOpen]);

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
    <div className={`admin-shell ${sidebarOpen ? 'sidebar-open' : 'sidebar-collapsed'}`}>
      <button
        type="button"
        className="admin-backdrop"
        aria-label={t('hideNav')}
        tabIndex={sidebarOpen ? 0 : -1}
        onClick={() => setSidebarOpen(false)}
      />
      <aside className="admin-sidebar">
        <div className="admin-brand-block">
          <p className="admin-brand">{t('brand')}</p>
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
                onClick={() => {
                  if (window.matchMedia('(max-width: 900px)').matches) {
                    setSidebarOpen(false);
                  }
                }}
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
        <div className="admin-topbar">
          <button type="button" className="button-ghost admin-nav-toggle" onClick={toggleSidebar}>
            {sidebarOpen ? t('hideNav') : t('showNav')}
          </button>
          <span className="muted admin-topbar-email">{activeUser?.email}</span>
        </div>
        <div className="admin-content">{children}</div>
      </div>
    </div>
  );
}
