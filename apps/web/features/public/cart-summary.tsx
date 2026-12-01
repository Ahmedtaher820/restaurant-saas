'use client';

import { minorToAed } from '@restaurant-saas/shared';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import type { PricedCartLine } from '@/lib/cart-pricing';
import { placeOrder } from '@/lib/orders-api';
import { useRouter } from '@/i18n/navigation';

interface CartSummaryProps {
  open: boolean;
  locale: 'ar' | 'en';
  restaurantSlug: string;
  lines: PricedCartLine[];
  tableCode: string | null;
  onClose: () => void;
  onSetQuantity: (productId: string, quantity: number) => void;
  onRemove: (productId: string) => void;
  onClear: () => void;
}

/**
 * Cart drawer with quantities, server-derived preview totals, and place-order.
 */
export function CartSummary({
  open,
  locale,
  restaurantSlug,
  lines,
  tableCode,
  onClose,
  onSetQuantity,
  onRemove,
  onClear,
}: CartSummaryProps) {
  const t = useTranslations('PublicMenu');
  const router = useRouter();
  const [notes, setNotes] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID());

  if (!open) {
    return null;
  }

  const totalMinor = lines.reduce((sum, line) => sum + line.lineTotalMinor, 0);
  const canCheckout = Boolean(tableCode) && lines.length > 0 && !submitting;

  const submit = async () => {
    if (!canCheckout) {
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const order = await placeOrder({
        restaurantSlug,
        lines: lines.map((line) => ({
          productId: line.productId,
          quantity: line.quantity,
        })),
        notes: notes.trim() || undefined,
        customerName: customerName.trim() || undefined,
        idempotencyKey,
      });
      onClear();
      setNotes('');
      setCustomerName('');
      setIdempotencyKey(crypto.randomUUID());
      onClose();
      router.push(`/orders/${order.trackingToken}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('placeFailed'));
      // Keep the same idempotency key so retries with identical payload are safe.
    } finally {
      setSubmitting(false);
    }
  };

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

          {lines.length > 0 ? (
            <div className="stack cart-checkout-fields">
              <label className="stack" style={{ gap: '0.35rem' }}>
                <span>{t('customerName')}</span>
                <input
                  value={customerName}
                  onChange={(event) => setCustomerName(event.target.value)}
                  maxLength={120}
                  autoComplete="name"
                />
              </label>
              <label className="stack" style={{ gap: '0.35rem' }}>
                <span>{t('notes')}</span>
                <textarea
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  maxLength={500}
                  rows={2}
                />
              </label>
            </div>
          ) : null}

          <div className="cart-footer">
            <p className="cart-total">
              {t('total')}: {minorToAed(totalMinor).toFixed(2)} AED
            </p>
            <p className="muted">{t('serverPriced')}</p>
            {!tableCode ? <p className="muted">{t('needTable')}</p> : null}
            {error ? <p className="form-error">{error}</p> : null}
            {lines.length > 0 ? (
              <div className="cart-actions">
                <button
                  type="button"
                  className="button-primary"
                  disabled={!canCheckout}
                  onClick={() => void submit()}
                >
                  {submitting ? t('placing') : t('placeOrder')}
                </button>
                <button type="button" className="button-secondary" onClick={onClear}>
                  {t('clearCart')}
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
