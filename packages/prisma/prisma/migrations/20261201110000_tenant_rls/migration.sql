-- Phase 3: PostgreSQL RLS as defense-in-depth for tenant tables.
-- NestJS currently connects as the table owner (`restaurant`), which bypasses RLS
-- unless FORCE ROW LEVEL SECURITY is set. We enable RLS + FORCE on tenant tables and
-- grant the privileged bypass only to an explicit app role used by Prisma.
--
-- Session variable contract (for non-bypass roles / Realtime / future constrained DB users):
--   SELECT set_config('app.restaurant_id', '<uuid>', true);
--   SELECT set_config('app.is_platform', 'true'|'false', true);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'restaurant_app') THEN
    CREATE ROLE restaurant_app NOINHERIT LOGIN PASSWORD 'restaurant_app';
  END IF;
END
$$;

GRANT USAGE ON SCHEMA public TO restaurant_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO restaurant_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO restaurant_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO restaurant_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO restaurant_app;

-- Allow current migrator/owner to keep bypassing via table ownership when not FORCED.
-- With FORCE RLS, owner must also pass policies unless BYPASSRLS attribute is set.
ALTER ROLE restaurant BYPASSRLS;
ALTER ROLE restaurant_app NOSUPERUSER NOBYPASSRLS;

ALTER TABLE restaurants ENABLE ROW LEVEL SECURITY;
ALTER TABLE restaurants FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS restaurants_tenant_isolation ON restaurants;
CREATE POLICY restaurants_tenant_isolation ON restaurants
  FOR ALL
  USING (
    current_setting('app.is_platform', true) = 'true'
    OR id::text = NULLIF(current_setting('app.restaurant_id', true), '')
  )
  WITH CHECK (
    current_setting('app.is_platform', true) = 'true'
    OR id::text = NULLIF(current_setting('app.restaurant_id', true), '')
  );

ALTER TABLE restaurant_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE restaurant_members FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS restaurant_members_tenant_isolation ON restaurant_members;
CREATE POLICY restaurant_members_tenant_isolation ON restaurant_members
  FOR ALL
  USING (
    current_setting('app.is_platform', true) = 'true'
    OR restaurant_id::text = NULLIF(current_setting('app.restaurant_id', true), '')
  )
  WITH CHECK (
    current_setting('app.is_platform', true) = 'true'
    OR restaurant_id::text = NULLIF(current_setting('app.restaurant_id', true), '')
  );

ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS audit_logs_tenant_isolation ON audit_logs;
CREATE POLICY audit_logs_tenant_isolation ON audit_logs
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
