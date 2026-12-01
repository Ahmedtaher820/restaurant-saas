-- Phase 4: restaurant cover image + COVER media purpose + unique object keys + RLS on media.

ALTER TYPE "MediaPurpose" ADD VALUE IF NOT EXISTS 'COVER';

ALTER TABLE "restaurants"
  ADD COLUMN IF NOT EXISTS "cover_asset_id" UUID;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'restaurants_logo_asset_id_fkey'
  ) THEN
    ALTER TABLE "restaurants"
      ADD CONSTRAINT "restaurants_logo_asset_id_fkey"
      FOREIGN KEY ("logo_asset_id") REFERENCES "media_assets"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'restaurants_cover_asset_id_fkey'
  ) THEN
    ALTER TABLE "restaurants"
      ADD CONSTRAINT "restaurants_cover_asset_id_fkey"
      FOREIGN KEY ("cover_asset_id") REFERENCES "media_assets"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS "media_assets_object_key_key" ON "media_assets"("object_key");

ALTER TABLE media_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE media_assets FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS media_assets_tenant_isolation ON media_assets;
CREATE POLICY media_assets_tenant_isolation ON media_assets
  FOR ALL
  USING (
    current_setting('app.is_platform', true) = 'true'
    OR restaurant_id IS NULL
    OR restaurant_id::text = NULLIF(current_setting('app.restaurant_id', true), '')
  )
  WITH CHECK (
    current_setting('app.is_platform', true) = 'true'
    OR restaurant_id IS NULL
    OR restaurant_id::text = NULLIF(current_setting('app.restaurant_id', true), '')
  );
