'use client';

import type { PublicProductDto } from '@restaurant-saas/shared';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

interface ProductSheetProps {
  product: PublicProductDto | null;
  locale: 'ar' | 'en';
  open: boolean;
  onClose: () => void;
  onAdd: (productId: string, quantity: number) => void;
}

/**
 * Mobile-first product details bottom sheet / modal.
 */
export function ProductSheet({ product, locale, open, onClose, onAdd }: ProductSheetProps) {
  if (!open || !product) {
    return null;
  }

  return (
    <ProductSheetBody
      key={product.id}
      product={product}
      locale={locale}
      onClose={onClose}
      onAdd={onAdd}
    />
  );
}

function ProductSheetBody({
  product,
  locale,
  onClose,
  onAdd,
}: {
  product: PublicProductDto;
  locale: 'ar' | 'en';
  onClose: () => void;
  onAdd: (productId: string, quantity: number) => void;
}) {
  const t = useTranslations('PublicMenu');
  const [quantity, setQuantity] = useState(1);
  const name = product.nameI18n[locale] || product.nameI18n.en;
  const description = product.descriptionI18n?.[locale] || product.descriptionI18n?.en;

  return (
    <div className="sheet-root" role="dialog" aria-modal="true" aria-label={name}>
      <button type="button" className="sheet-backdrop" aria-label={t('close')} onClick={onClose} />
      <div className="sheet-panel">
        {product.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={toBrowserMediaUrl(product.imageUrl)} alt="" className="sheet-image" />
        ) : (
          <div className="sheet-image placeholder" />
        )}
        <div className="stack sheet-body">
          <header className="stack" style={{ gap: '0.35rem' }}>
            <h2>{name}</h2>
            <p className="price-tag">
              {product.priceAed.toFixed(2)} {product.currency}
            </p>
            {description ? <p className="muted">{description}</p> : null}
          </header>

          <div className="qty-controls" aria-label={t('quantity')}>
            <button
              type="button"
              className="button-secondary"
              onClick={() => setQuantity((value) => Math.max(1, value - 1))}
            >
              −
            </button>
            <span>{quantity}</span>
            <button
              type="button"
              className="button-secondary"
              onClick={() => setQuantity((value) => Math.min(99, value + 1))}
            >
              +
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              onAdd(product.id, quantity);
              onClose();
            }}
          >
            {t('addToCart')}
          </button>
        </div>
      </div>
    </div>
  );
}

function toBrowserMediaUrl(url: string): string {
  try {
    const parsed = new URL(url);
    if (parsed.pathname.includes('/public/media/')) {
      return `/backend${parsed.pathname.replace(/^\/api\/v1/, '')}${parsed.search}`;
    }
  } catch {
    // fall through
  }
  return url;
}
