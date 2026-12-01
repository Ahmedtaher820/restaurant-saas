'use client';

import { minorToAed } from '@restaurant-saas/shared';
import { useTranslations } from 'next-intl';

import type { PricedCartLine } from '@/lib/cart-pricing';

interface CartSummaryProps {
  open: boolean;
  locale: 'ar' | 'en';
  lines: PricedCartLine[];
  tableCode: string | null;
  onClose: () => void;
  onSetQuantity: (productId: string, quantity: number) => void;
  onRemove: (productId: string) => void;
  onClear: () => void;
}

/**
 * Cart drawer with quantities and server-derived totals (no checkout yet).
 */
export function CartSummary({
  open,
  locale,
  lines,
  tableCode,
  onClose,
  onSetQuantity,
  onRemove,
  onClear,
}: CartSummaryProps) {
  const t = useTranslations('PublicMenu');
  if (!open) {
    return null;
  }

  const totalMinor = lines.reduce((sum, line) => sum + line.lineTotalMinor, 0);

  return (
    <div className="sheet-root" role="dialog" aria-modal="true" aria-label={t('cartTitle')}>
      <button type="button" className="sheet-backdrop" aria-label={t('close')} onClick={onClose} />
      <div className="sheet-panel cart-panel">
        <div className="stack sheet-body">
          <header className="cart-header">
            <div>
              <h2>{t('cartTitle')}</h2>
              {tableCode ? (
                <p className="muted">{t('tableLabel', { code: tableCode })}</p>
              ) : (
                <p className="muted">{t('browseOnly')}</p>
              )}
            </div>
            <button type="button" className="button-ghost" onClick={onClose}>
              {t('close')}
            </button>
          </header>

          {lines.length === 0 ? (
            <p className="muted">{t('cartEmpty')}</p>
          ) : (
            <ul className="cart-lines">
              {lines.map((line) => (
                <li key={line.productId} className="cart-line">
                  <div className="stack" style={{ gap: '0.2rem' }}>
                    <strong>{line.nameI18n[locale] || line.nameI18n.en}</strong>
                    <span className="muted">
                      {minorToAed(line.unitPriceMinor).toFixed(2)} {line.currency}
                    </span>
                  </div>
                  <div className="qty-controls">
                    <button
                      type="button"
                      className="button-secondary"
                      onClick={() => onSetQuantity(line.productId, line.quantity - 1)}
                    >
                      −
                    </button>
                    <span>{line.quantity}</span>
                    <button
                      type="button"
                      className="button-secondary"
                      onClick={() => onSetQuantity(line.productId, line.quantity + 1)}
                    >
                      +
                    </button>
                  </div>
                  <button
                    type="button"
                    className="button-ghost"
                    onClick={() => onRemove(line.productId)}
                  >
                    {t('remove')}
                  </button>
                </li>
              ))}
            </ul>
          )}

          <div className="cart-footer">
            <p className="cart-total">
              {t('total')}: {minorToAed(totalMinor).toFixed(2)} AED
            </p>
            <p className="muted">{t('noCheckoutYet')}</p>
            {lines.length > 0 ? (
              <button type="button" className="button-secondary" onClick={onClear}>
                {t('clearCart')}
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
