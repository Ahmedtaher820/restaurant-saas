'use client';

import { useTranslations } from 'next-intl';

interface LoadingStateProps {
  label?: string;
}

/**
 * Compact loading placeholder used across admin screens.
 */
export function LoadingState({ label }: LoadingStateProps) {
  const t = useTranslations('UiStates');
  return (
    <div className="state-block state-loading" role="status" aria-live="polite">
      <span className="state-pulse" aria-hidden />
      <p>{label ?? t('loading')}</p>
    </div>
  );
}
