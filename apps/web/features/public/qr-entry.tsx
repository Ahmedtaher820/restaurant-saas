'use client';

import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useEffect } from 'react';

import { ErrorState } from '@/components/ui/error-state';
import { LoadingState } from '@/components/ui/loading-state';
import { useRouter } from '@/i18n/navigation';
import { validateQrToken } from '@/lib/tables-api';
import { useCartStore } from '@/stores/cart-store';
import { useSessionStore } from '@/stores/session-store';

interface QrEntryProps {
  token: string;
}

/**
 * Validates a scanned QR token, stores server-bound table context, then opens the menu.
 */
export function QrEntry({ token }: QrEntryProps) {
  const t = useTranslations('QrEntryPage');
  const router = useRouter();
  const setFromQrValidate = useSessionStore((state) => state.setFromQrValidate);
  const ensureRestaurant = useCartStore((state) => state.ensureRestaurant);

  const validateQuery = useQuery({
    queryKey: ['public', 'qr', token],
    queryFn: () => validateQrToken(token),
    retry: false,
  });

  useEffect(() => {
    if (!validateQuery.data) {
      return;
    }
    setFromQrValidate(validateQuery.data);
    ensureRestaurant(validateQuery.data.restaurantId);
    router.replace(`/r/${validateQuery.data.restaurantSlug}/menu`);
  }, [ensureRestaurant, router, setFromQrValidate, validateQuery.data]);

  if (validateQuery.isLoading) {
    return <LoadingState label={t('validating')} />;
  }

  if (validateQuery.isError) {
    return (
      <ErrorState
        message={validateQuery.error instanceof Error ? validateQuery.error.message : t('invalid')}
        onRetry={() => void validateQuery.refetch()}
      />
    );
  }

  return (
    <div className="panel stack">
      <h1>{t('title')}</h1>
      <p className="muted">{t('redirecting')}</p>
    </div>
  );
}
