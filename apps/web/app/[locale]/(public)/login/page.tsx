import { setRequestLocale } from 'next-intl/server';

import { LoginForm } from '@/features/auth/login-form';

export default async function LoginPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ next?: string }>;
}) {
  const { locale } = await params;
  const { next } = await searchParams;
  setRequestLocale(locale);

  return (
    <div className="stack">
      <LoginForm nextPath={next} />
    </div>
  );
}
