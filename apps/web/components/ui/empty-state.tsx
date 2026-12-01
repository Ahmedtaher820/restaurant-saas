'use client';

import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

interface EmptyStateProps {
  title?: string;
  description?: string;
  action?: ReactNode;
}

/**
 * Empty-data placeholder for lists and media slots.
 */
export function EmptyState({ title, description, action }: EmptyStateProps) {
  const t = useTranslations('UiStates');
  return (
    <div className="state-block state-empty">
      <h2>{title ?? t('emptyTitle')}</h2>
      <p className="muted">{description ?? t('emptyBody')}</p>
      {action}
    </div>
  );
}
