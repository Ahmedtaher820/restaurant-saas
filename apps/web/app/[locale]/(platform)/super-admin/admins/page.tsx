import { setRequestLocale } from 'next-intl/server';

import { PlatformAdminsManager } from '@/features/platform/admins-manager';

export default async function SuperAdminAdminsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <PlatformAdminsManager />;
}
