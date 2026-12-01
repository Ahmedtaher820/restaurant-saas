'use client';

import { useTranslations } from 'next-intl';

interface ErrorStateProps {
  message?: string;
  onRetry?: () => void;
}

/**
 * Error placeholder with optional retry action.
 */
export function ErrorState({ message, onRetry }: ErrorStateProps) {
  const t = useTranslations('UiStates');
  return (
    <div className="state-block state-error" role="alert">
      <h2>{t('errorTitle')}</h2>
      <p>{message ?? t('errorBody')}</p>
      {onRetry ? (
        <button type="button" className="button-secondary" onClick={onRetry}>
          {t('retry')}
        </button>
      ) : null}
    </div>
  );
}
