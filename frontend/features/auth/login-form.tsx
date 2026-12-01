'use client';

import { useRouter } from '@/i18n/navigation';
import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';

import { loginRequest } from '@/lib/api-client';
import { useAuthStore } from '@/stores/auth-store';

interface LoginFormProps {
  nextPath?: string;
}

/**
 * Email/password login form. Tokens are stored only in httpOnly cookies.
 */
export function LoginForm({ nextPath }: LoginFormProps) {
  const t = useTranslations('LoginPage');
  const router = useRouter();
  const setUser = useAuthStore((state) => state.setUser);
  const [email, setEmail] = useState('admin@example.com');
  const [password, setPassword] = useState('ChangeMeNow!123');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);

    try {
      const session = await loginRequest(email, password);
      setUser(session.user);

      if (nextPath) {
        // `next` comes from middleware as a locale-prefixed path.
        window.location.assign(nextPath);
        return;
      }

      const destination =
        session.user.role === 'SUPER_ADMIN' || session.user.role === 'PLATFORM_SUPPORT'
          ? '/super-admin/restaurants'
          : '/admin/dashboard';
      router.replace(destination);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('unknownError'));
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="panel stack" onSubmit={onSubmit}>
      <h1 className="brand">{t('title')}</h1>
      <p className="muted">{t('description')}</p>

      <aside className="muted" aria-label={t('demoHintLabel')}>
        <p>{t('demoHint')}</p>
        <p>
          <strong>{t('demoSuperAdmin')}</strong>
          <br />
          <span dir="ltr">admin@example.com / ChangeMeNow!123</span>
        </p>
        <p>
          <strong>{t('demoOwner')}</strong>
          <br />
          <span dir="ltr">owner@demo-cafe.test / OwnerPass123!</span>
        </p>
      </aside>

      <label className="stack">
        <span>{t('email')}</span>
        <input
          type="email"
          name="email"
          autoComplete="username"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
      </label>

      <label className="stack">
        <span>{t('password')}</span>
        <input
          type="password"
          name="password"
          autoComplete="current-password"
          required
          minLength={8}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
      </label>

      {error ? <p role="alert">{error}</p> : null}

      <button type="submit" disabled={pending}>
        {pending ? t('submitting') : t('submit')}
      </button>
    </form>
  );
}
