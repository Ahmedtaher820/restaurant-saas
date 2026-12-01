-- Phase 8: order status machine updates, tracking token, RLS.

CREATE TYPE "OrderStatus_new" AS ENUM (
  'PENDING',
  'ACCEPTED',
  'REJECTED',
  'PREPARING',
  'READY',
  'COMPLETED',
  'CANCELLED'
);

ALTER TABLE "orders"
  ALTER COLUMN "status" DROP DEFAULT;

ALTER TABLE "orders"
  ALTER COLUMN "status" TYPE "OrderStatus_new"
  USING (
    CASE "status"::text
      WHEN 'SERVED' THEN 'COMPLETED'
      WHEN 'CANCELED' THEN 'CANCELLED'
      ELSE "status"::text
    END::"OrderStatus_new"
  );

ALTER TABLE "order_status_events"
  ALTER COLUMN "from_status" TYPE "OrderStatus_new"
  USING (
    CASE "from_status"::text
      WHEN 'SERVED' THEN 'COMPLETED'
      WHEN 'CANCELED' THEN 'CANCELLED'
      WHEN NULL THEN NULL
      ELSE "from_status"::text
    END::"OrderStatus_new"
  );

ALTER TABLE "order_status_events"
  ALTER COLUMN "to_status" TYPE "OrderStatus_new"
  USING (
    CASE "to_status"::text
      WHEN 'SERVED' THEN 'COMPLETED'
      WHEN 'CANCELED' THEN 'CANCELLED'
      ELSE "to_status"::text
    END::"OrderStatus_new"
  );

DROP TYPE "OrderStatus";
ALTER TYPE "OrderStatus_new" RENAME TO "OrderStatus";

ALTER TABLE "orders"
  ALTER COLUMN "status" SET DEFAULT 'PENDING'::"OrderStatus";

ALTER TABLE "orders"
  ADD COLUMN IF NOT EXISTS "tracking_token" TEXT,
  ADD COLUMN IF NOT EXISTS "rejected_at" TIMESTAMPTZ(6);

UPDATE "orders"
SET "tracking_token" = replace(gen_random_uuid()::text, '-', '')
WHERE "tracking_token" IS NULL;

ALTER TABLE "orders"
  ALTER COLUMN "tracking_token" SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS "orders_tracking_token_key"
  ON "orders"("tracking_token");

-- Tenant RLS for order tables
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE orders FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS orders_tenant_isolation ON orders;
CREATE POLICY orders_tenant_isolation ON orders
  FOR ALL
  USING (
    current_setting('app.is_platform', true) = 'true'
    OR restaurant_id::text = NULLIF(current_setting('app.restaurant_id', true), '')
  )
  WITH CHECK (
    current_setting('app.is_platform', true) = 'true'
    OR restaurant_id::text = NULLIF(current_setting('app.restaurant_id', true), '')
  );

ALTER TABLE order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_items FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS order_items_tenant_isolation ON order_items;
CREATE POLICY order_items_tenant_isolation ON order_items
  FOR ALL
  USING (
    current_setting('app.is_platform', true) = 'true'
    OR restaurant_id::text = NULLIF(current_setting('app.restaurant_id', true), '')
  )
  WITH CHECK (
    current_setting('app.is_platform', true) = 'true'
    OR restaurant_id::text = NULLIF(current_setting('app.restaurant_id', true), '')
  );

ALTER TABLE order_status_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_status_events FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS order_status_events_tenant_isolation ON order_status_events;
CREATE POLICY order_status_events_tenant_isolation ON order_status_events
  FOR ALL
  USING (
    current_setting('app.is_platform', true) = 'true'
    OR restaurant_id::text = NULLIF(current_setting('app.restaurant_id', true), '')
  )
  WITH CHECK (
    current_setting('app.is_platform', true) = 'true'
    OR restaurant_id::text = NULLIF(current_setting('app.restaurant_id', true), '')
  );

ALTER TABLE idempotency_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE idempotency_keys FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS idempotency_keys_tenant_isolation ON idempotency_keys;
CREATE POLICY idempotency_keys_tenant_isolation ON idempotency_keys
  FOR ALL
  USING (
    current_setting('app.is_platform', true) = 'true'
    OR restaurant_id::text = NULLIF(current_setting('app.restaurant_id', true), '')
  )
  WITH CHECK (
    current_setting('app.is_platform', true) = 'true'
    OR restaurant_id::text = NULLIF(current_setting('app.restaurant_id', true), '')
  );
