-- Phase 9: offer kinds/schedules/products + helpful platform indexes

CREATE TYPE "OfferKind" AS ENUM ('DISCOUNT', 'COMBO');

ALTER TABLE "offers"
  ADD COLUMN "kind" "OfferKind" NOT NULL DEFAULT 'DISCOUNT',
  ADD COLUMN "original_price_minor" INTEGER,
  ADD COLUMN "discounted_price_minor" INTEGER,
  ADD COLUMN "active_days" JSONB,
  ADD COLUMN "active_time_start" TEXT,
  ADD COLUMN "active_time_end" TEXT;

CREATE TABLE "offer_products" (
  "offer_id" UUID NOT NULL,
  "product_id" UUID NOT NULL,
  "quantity" INTEGER NOT NULL DEFAULT 1,
  "sort_order" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "offer_products_pkey" PRIMARY KEY ("offer_id", "product_id")
);

CREATE INDEX "offer_products_product_id_idx" ON "offer_products"("product_id");
CREATE INDEX "offers_restaurant_id_is_active_starts_at_idx" ON "offers"("restaurant_id", "is_active", "starts_at");
CREATE INDEX "offers_restaurant_id_kind_is_active_idx" ON "offers"("restaurant_id", "kind", "is_active");

-- Drop older narrower index if present; replaced by composite above.
DROP INDEX IF EXISTS "offers_restaurant_id_is_active_idx";

ALTER TABLE "offer_products"
  ADD CONSTRAINT "offer_products_offer_id_fkey"
  FOREIGN KEY ("offer_id") REFERENCES "offers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "offer_products"
  ADD CONSTRAINT "offer_products_product_id_fkey"
  FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- RLS for offer tables (defense in depth; Prisma still uses bypass role).
ALTER TABLE "offers" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "offers" FORCE ROW LEVEL SECURITY;
ALTER TABLE "offer_products" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "offer_products" FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS offers_tenant_isolation ON "offers";
CREATE POLICY offers_tenant_isolation ON "offers"
  USING (
    current_setting('app.is_platform', true) = 'true'
    OR restaurant_id::text = current_setting('app.restaurant_id', true)
  )
  WITH CHECK (
    current_setting('app.is_platform', true) = 'true'
    OR restaurant_id::text = current_setting('app.restaurant_id', true)
  );

DROP POLICY IF EXISTS offer_products_tenant_isolation ON "offer_products";
CREATE POLICY offer_products_tenant_isolation ON "offer_products"
  USING (
    current_setting('app.is_platform', true) = 'true'
    OR EXISTS (
      SELECT 1 FROM "offers" o
      WHERE o.id = offer_id
        AND o.restaurant_id::text = current_setting('app.restaurant_id', true)
    )
  )
  WITH CHECK (
    current_setting('app.is_platform', true) = 'true'
    OR EXISTS (
      SELECT 1 FROM "offers" o
      WHERE o.id = offer_id
        AND o.restaurant_id::text = current_setting('app.restaurant_id', true)
    )
  );

GRANT SELECT, INSERT, UPDATE, DELETE ON "offers" TO restaurant_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON "offer_products" TO restaurant_app;
