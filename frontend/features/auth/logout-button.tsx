'use client';

import { useRouter } from '@/i18n/navigation';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { logoutRequest } from '@/lib/api-client';
import { useAuthStore } from '@/stores/auth-store';

/**
 * Clears server session cookies and in-memory auth state.
 */
export function LogoutButton() {
  const t = useTranslations('AuthActions');
  const router = useRouter();
  const clear = useAuthStore((state) => state.clear);
  const [pending, setPending] = useState(false);

  async function onClick() {
    setPending(true);
    try {
      await logoutRequest();
      clear();
      router.replace('/login');
    } finally {
      setPending(false);
    }
  }

  return (
    <button type="button" onClick={onClick} disabled={pending}>
      {pending ? t('loggingOut') : t('logout')}
    </button>
  );
}
