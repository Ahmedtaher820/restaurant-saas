-- Phase 6: RLS for dining tables and QR tokens.

ALTER TABLE dining_tables ENABLE ROW LEVEL SECURITY;
ALTER TABLE dining_tables FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS dining_tables_tenant_isolation ON dining_tables;
CREATE POLICY dining_tables_tenant_isolation ON dining_tables
  FOR ALL
  USING (
    current_setting('app.is_platform', true) = 'true'
    OR restaurant_id::text = NULLIF(current_setting('app.restaurant_id', true), '')
  )
  WITH CHECK (
    current_setting('app.is_platform', true) = 'true'
    OR restaurant_id::text = NULLIF(current_setting('app.restaurant_id', true), '')
  );

ALTER TABLE qr_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE qr_tokens FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS qr_tokens_tenant_isolation ON qr_tokens;
CREATE POLICY qr_tokens_tenant_isolation ON qr_tokens
  FOR ALL
  USING (
    current_setting('app.is_platform', true) = 'true'
    OR restaurant_id::text = NULLIF(current_setting('app.restaurant_id', true), '')
  )
  WITH CHECK (
    current_setting('app.is_platform', true) = 'true'
    OR restaurant_id::text = NULLIF(current_setting('app.restaurant_id', true), '')
  );

CREATE INDEX IF NOT EXISTS dining_tables_restaurant_active_idx
  ON dining_tables (restaurant_id, is_active)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS qr_tokens_hash_status_idx
  ON qr_tokens (token_hash, status);
