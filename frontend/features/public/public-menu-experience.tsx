'use client';

import type { PublicProductDto } from '@restaurant-saas/shared';
import { useQuery } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useRef, useState, type CSSProperties } from 'react';

import { ErrorState } from '@/components/ui/error-state';
import { LoadingState } from '@/components/ui/loading-state';
import { indexPublicProducts, priceCartLines, sumCartMinor } from '@/lib/cart-pricing';
import { fetchPublicMenu } from '@/lib/public-menu-api';
import { queryKeys } from '@/lib/query-keys';
import { useCartStore } from '@/stores/cart-store';
import { useSessionStore } from '@/stores/session-store';
import { CartSummary } from '@/features/public/cart-summary';
import { ProductSheet } from '@/features/public/product-sheet';

interface PublicMenuExperienceProps {
  restaurantSlug: string;
}

function categoryHash(categoryId: string): string {
  return `category-${categoryId}`;
}

function readCategoryIdFromHash(): string | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const hash = window.location.hash.replace(/^#/, '');
  if (!hash.startsWith('category-')) {
    return null;
  }
  return hash.slice('category-'.length) || null;
}

/**
 * Public customer menu: category hub first, then full menu deep-linked by hash.
 */
export function PublicMenuExperience({ restaurantSlug }: PublicMenuExperienceProps) {
  const t = useTranslations('PublicMenu');
  const locale = useLocale() as 'ar' | 'en';
  const session = useSessionStore();
  const cartRestaurantId = useCartStore((state) => state.restaurantId);
  const lines = useCartStore((state) => state.lines);
  const ensureRestaurant = useCartStore((state) => state.ensureRestaurant);
  const addProduct = useCartStore((state) => state.addProduct);
  const setQuantity = useCartStore((state) => state.setQuantity);
  const removeProduct = useCartStore((state) => state.removeProduct);
  const clearCart = useCartStore((state) => state.clear);

  const [view, setView] = useState<'hub' | 'menu'>('hub');
  const [activeCategoryId, setActiveCategoryId] = useState<string | null>(null);
  const [selectedProduct, setSelectedProduct] = useState<PublicProductDto | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const sectionRefs = useRef<Record<string, HTMLElement | null>>({});

  const menuQuery = useQuery({
    queryKey: queryKeys.publicMenu(restaurantSlug),
    queryFn: () => fetchPublicMenu(restaurantSlug),
  });

  useEffect(() => {
    const restaurantId = menuQuery.data?.restaurantId;
    if (restaurantId) {
      ensureRestaurant(restaurantId);
    }
  }, [ensureRestaurant, menuQuery.data?.restaurantId]);

  useEffect(() => {
    const applyHash = () => {
      const categoryId = readCategoryIdFromHash();
      if (categoryId) {
        setView('menu');
        setActiveCategoryId(categoryId);
        requestAnimationFrame(() => {
          sectionRefs.current[categoryId]?.scrollIntoView({
            behavior: 'smooth',
            block: 'start',
          });
        });
        return;
      }
      setView('hub');
    };

    applyHash();
    window.addEventListener('hashchange', applyHash);
    return () => window.removeEventListener('hashchange', applyHash);
  }, [menuQuery.data]);

  useEffect(() => {
    if (view !== 'menu') {
      return;
    }
    const categories = menuQuery.data?.categories ?? [];
    if (categories.length === 0) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        const top = visible[0];
        if (top?.target.id) {
          setActiveCategoryId(top.target.id.replace('category-', ''));
        }
      },
      {
        rootMargin: '-30% 0px -55% 0px',
        threshold: [0.15, 0.35, 0.6],
      },
    );

    for (const category of categories) {
      const node = sectionRefs.current[category.id];
      if (node) {
        observer.observe(node);
      }
    }

    return () => observer.disconnect();
  }, [menuQuery.data, view]);

  if (menuQuery.isLoading) {
    return <LoadingState label={t('loading')} />;
  }

  if (menuQuery.isError || !menuQuery.data) {
    return <ErrorState onRetry={() => void menuQuery.refetch()} />;
  }

  const menu = menuQuery.data;
  const resolvedActiveCategoryId = activeCategoryId ?? menu.categories[0]?.id ?? null;
  const catalog = indexPublicProducts(menu);
  const pricedLines = priceCartLines(lines, catalog);
  const itemCount = pricedLines.reduce((sum, line) => sum + line.quantity, 0);
  const totalMinor = sumCartMinor(pricedLines);
  const name = menu.nameI18n[locale] || menu.nameI18n.en;
  const tableMatchesRestaurant =
    session.restaurantId === menu.restaurantId ? session.tableCode : null;

  const brandStyle = {
    '--brand-primary': menu.branding.primaryColor,
    '--brand-secondary': menu.branding.secondaryColor,
    '--brand-accent': menu.branding.accentColor,
  } as CSSProperties;

  function openCategory(categoryId: string) {
    setView('menu');
    setActiveCategoryId(categoryId);
    history.replaceState(
      null,
      '',
      `${window.location.pathname}${window.location.search}#${categoryHash(categoryId)}`,
    );
  }

  function backToHub() {
    setView('hub');
    history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  return (
    <div className="public-menu" style={brandStyle}>
      <header className="public-hero">
        {menu.coverUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={toBrowserMediaUrl(menu.coverUrl)} alt="" className="public-hero-media" />
        ) : (
          <div className="public-hero-media placeholder" />
        )}
        <div className="public-hero-copy">
          {menu.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={toBrowserMediaUrl(menu.logoUrl)} alt="" className="public-logo" />
          ) : null}
          <p className="eyebrow">{menu.slug}</p>
          <h1>{name}</h1>
          {menu.descriptionI18n ? (
            <p>{menu.descriptionI18n[locale] || menu.descriptionI18n.en}</p>
          ) : null}
          {tableMatchesRestaurant ? (
            <p className="table-chip">{t('diningAt', { code: tableMatchesRestaurant })}</p>
          ) : (
            <p className="muted">{t('scanHint')}</p>
          )}
        </div>
      </header>

      {menu.categories.length === 0 ? (
        <p className="muted public-empty">{t('emptyMenu')}</p>
      ) : view === 'hub' ? (
        <section className="category-hub" aria-label={t('categories')}>
          <h2 className="category-hub-title">{t('chooseCategory')}</h2>
          <p className="muted category-hub-subtitle">{t('chooseCategoryBody')}</p>
          <div className="category-hub-grid">
            {menu.categories.map((category) => {
              const label = category.nameI18n[locale] || category.nameI18n.en;
              const count = category.products.length;
              return (
                <button
                  key={category.id}
                  type="button"
                  className="category-hub-card"
                  onClick={() => openCategory(category.id)}
                >
                  <strong>{label}</strong>
                  <span className="muted">
                    {t('itemCount', { count })}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      ) : (
        <>
          <div className="menu-browse-bar">
            <button type="button" className="button-ghost" onClick={backToHub}>
              {t('backToCategories')}
            </button>
          </div>
          <nav className="category-sticky" aria-label={t('categories')}>
            <div className="category-sticky-track">
              {menu.categories.map((category) => {
                const label = category.nameI18n[locale] || category.nameI18n.en;
                return (
                  <button
                    key={category.id}
                    type="button"
                    className={`category-chip ${resolvedActiveCategoryId === category.id ? 'is-active' : ''}`}
                    onClick={() => openCategory(category.id)}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </nav>

          <div className="public-sections">
            {menu.categories.map((category) => (
              <section
                key={category.id}
                id={categoryHash(category.id)}
                ref={(node) => {
                  sectionRefs.current[category.id] = node;
                }}
                className="category-section"
              >
                <h2>{category.nameI18n[locale] || category.nameI18n.en}</h2>
                {category.descriptionI18n ? (
                  <p className="muted">
                    {category.descriptionI18n[locale] || category.descriptionI18n.en}
                  </p>
                ) : null}
                <div className="product-grid">
                  {category.products.map((product) => {
                    const productName = product.nameI18n[locale] || product.nameI18n.en;
                    const description =
                      product.descriptionI18n?.[locale] || product.descriptionI18n?.en;
                    return (
                      <button
                        key={product.id}
                        type="button"
                        className="product-card"
                        onClick={() => {
                          setSelectedProduct(product);
                          setSheetOpen(true);
                        }}
                      >
                        {product.imageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={toBrowserMediaUrl(product.imageUrl)}
                            alt=""
                            className="product-card-image"
                          />
                        ) : (
                          <div className="product-card-image placeholder" />
                        )}
                        <span className="product-card-copy">
                          <strong>{productName}</strong>
                          {description ? <span className="muted clamp-2">{description}</span> : null}
                          <span className="price-tag">
                            {product.priceAed.toFixed(2)} {product.currency}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        </>
      )}

      <button type="button" className="cart-fab" onClick={() => setCartOpen(true)}>
        <span>{t('cart')}</span>
        <span>
          {itemCount} · {(totalMinor / 100).toFixed(2)} AED
        </span>
      </button>

      <ProductSheet
        product={selectedProduct}
        locale={locale}
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        onAdd={(productId, quantity) => {
          if (cartRestaurantId && cartRestaurantId !== menu.restaurantId) {
            ensureRestaurant(menu.restaurantId);
          }
          addProduct(productId, quantity);
        }}
      />

      <CartSummary
        open={cartOpen}
        locale={locale}
        restaurantSlug={menu.slug}
        lines={pricedLines}
        tableCode={tableMatchesRestaurant}
        onClose={() => setCartOpen(false)}
        onSetQuantity={setQuantity}
        onRemove={removeProduct}
        onClear={clearCart}
      />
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
