-- Phase 5: RLS defense-in-depth for menu tables (normalized categories/products already exist).

ALTER TABLE categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE categories FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS categories_tenant_isolation ON categories;
CREATE POLICY categories_tenant_isolation ON categories
  FOR ALL
  USING (
    current_setting('app.is_platform', true) = 'true'
    OR restaurant_id::text = NULLIF(current_setting('app.restaurant_id', true), '')
  )
  WITH CHECK (
    current_setting('app.is_platform', true) = 'true'
    OR restaurant_id::text = NULLIF(current_setting('app.restaurant_id', true), '')
  );

ALTER TABLE products ENABLE ROW LEVEL SECURITY;
ALTER TABLE products FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS products_tenant_isolation ON products;
CREATE POLICY products_tenant_isolation ON products
  FOR ALL
  USING (
    current_setting('app.is_platform', true) = 'true'
    OR restaurant_id::text = NULLIF(current_setting('app.restaurant_id', true), '')
  )
  WITH CHECK (
    current_setting('app.is_platform', true) = 'true'
    OR restaurant_id::text = NULLIF(current_setting('app.restaurant_id', true), '')
  );

-- Helpful partial indexes for active menu reads.
CREATE INDEX IF NOT EXISTS categories_restaurant_active_sort_idx
  ON categories (restaurant_id, sort_order)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS products_restaurant_active_sort_idx
  ON products (restaurant_id, category_id, sort_order)
  WHERE deleted_at IS NULL;
