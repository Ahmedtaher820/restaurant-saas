-- Phase 7.5: AI menu importer tables + media purposes + product attributes.

ALTER TYPE "MediaPurpose" ADD VALUE IF NOT EXISTS 'MENU_IMPORT_SOURCE';
ALTER TYPE "MediaPurpose" ADD VALUE IF NOT EXISTS 'MENU_IMPORT_CROP';

CREATE TYPE "MenuImportStatus" AS ENUM (
  'OPEN',
  'QUEUED',
  'PROCESSING',
  'NEEDS_REVIEW',
  'PARTIAL_FAILED',
  'FAILED',
  'PUBLISHED',
  'CANCELLED'
);

CREATE TYPE "MenuImportFileStatus" AS ENUM (
  'UPLOADED',
  'QUEUED',
  'PROCESSING',
  'COMPLETED',
  'FAILED'
);

CREATE TYPE "MenuImportJobKind" AS ENUM (
  'PARSE_FILE',
  'EXTRACT_PAGE',
  'DETECT_IMAGES',
  'DEDUPE_FINALIZE'
);

CREATE TYPE "MenuImportJobStatus" AS ENUM (
  'PENDING',
  'RUNNING',
  'SUCCEEDED',
  'FAILED',
  'CANCELLED'
);

CREATE TYPE "MenuImportDraftStatus" AS ENUM (
  'DRAFT',
  'APPROVED',
  'REJECTED',
  'PUBLISHED',
  'SKIPPED_DUPLICATE'
);

CREATE TYPE "MenuImportImageStatus" AS ENUM (
  'NONE',
  'CANDIDATE',
  'CONFIRMED',
  'REJECTED_DECORATIVE',
  'REJECTED_AMBIGUOUS'
);

ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "attributes" JSONB;

CREATE TABLE "menu_imports" (
  "id" UUID NOT NULL,
  "restaurant_id" UUID NOT NULL,
  "status" "MenuImportStatus" NOT NULL DEFAULT 'OPEN',
  "created_by" UUID NOT NULL,
  "options" JSONB NOT NULL DEFAULT '{}',
  "progress" JSONB NOT NULL DEFAULT '{}',
  "error_summary" TEXT,
  "published_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "menu_imports_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "menu_import_source_files" (
  "id" UUID NOT NULL,
  "import_id" UUID NOT NULL,
  "restaurant_id" UUID NOT NULL,
  "media_asset_id" UUID NOT NULL,
  "file_name" TEXT NOT NULL,
  "mime_type" TEXT NOT NULL,
  "byte_size" INTEGER NOT NULL,
  "content_hash" TEXT NOT NULL,
  "page_count" INTEGER NOT NULL DEFAULT 1,
  "status" "MenuImportFileStatus" NOT NULL DEFAULT 'UPLOADED',
  "error_code" TEXT,
  "error_message" TEXT,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "menu_import_source_files_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "menu_import_pages" (
  "id" UUID NOT NULL,
  "import_id" UUID NOT NULL,
  "source_file_id" UUID NOT NULL,
  "restaurant_id" UUID NOT NULL,
  "page_index" INTEGER NOT NULL,
  "status" "MenuImportFileStatus" NOT NULL DEFAULT 'QUEUED',
  "error_code" TEXT,
  "error_message" TEXT,
  "raw_text" TEXT,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "menu_import_pages_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "menu_import_jobs" (
  "id" UUID NOT NULL,
  "import_id" UUID NOT NULL,
  "restaurant_id" UUID NOT NULL,
  "source_file_id" UUID,
  "page_id" UUID,
  "kind" "MenuImportJobKind" NOT NULL,
  "status" "MenuImportJobStatus" NOT NULL DEFAULT 'PENDING',
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "max_attempts" INTEGER NOT NULL DEFAULT 3,
  "idempotency_key" TEXT NOT NULL,
  "locked_at" TIMESTAMPTZ(6),
  "locked_by" TEXT,
  "last_error" TEXT,
  "result" JSONB,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "menu_import_jobs_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "menu_import_draft_categories" (
  "id" UUID NOT NULL,
  "import_id" UUID NOT NULL,
  "restaurant_id" UUID NOT NULL,
  "name_i18n" JSONB NOT NULL,
  "description_i18n" JSONB,
  "name_confidence" DOUBLE PRECISION,
  "description_confidence" DOUBLE PRECISION,
  "sort_order" INTEGER NOT NULL DEFAULT 0,
  "fingerprint" TEXT NOT NULL,
  "status" "MenuImportDraftStatus" NOT NULL DEFAULT 'DRAFT',
  "published_category_id" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "menu_import_draft_categories_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "menu_import_draft_products" (
  "id" UUID NOT NULL,
  "import_id" UUID NOT NULL,
  "restaurant_id" UUID NOT NULL,
  "draft_category_id" UUID,
  "name_i18n" JSONB NOT NULL,
  "description_i18n" JSONB,
  "price_minor" INTEGER,
  "currency" CHAR(3),
  "size_label" TEXT,
  "variants" JSONB,
  "add_ons" JSONB,
  "extras" JSONB,
  "is_combo" BOOLEAN NOT NULL DEFAULT false,
  "field_confidences" JSONB NOT NULL DEFAULT '{}',
  "fingerprint" TEXT NOT NULL,
  "duplicate_of_id" UUID,
  "source_page_indexes" JSONB NOT NULL DEFAULT '[]',
  "source_file_ids" JSONB NOT NULL DEFAULT '[]',
  "cropped_image_asset_id" UUID,
  "image_association_confidence" DOUBLE PRECISION,
  "image_status" "MenuImportImageStatus" NOT NULL DEFAULT 'NONE',
  "status" "MenuImportDraftStatus" NOT NULL DEFAULT 'DRAFT',
  "published_product_id" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "menu_import_draft_products_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "menu_import_usage_daily" (
  "id" UUID NOT NULL,
  "restaurant_id" UUID NOT NULL,
  "day" DATE NOT NULL,
  "files_processed" INTEGER NOT NULL DEFAULT 0,
  "pages_processed" INTEGER NOT NULL DEFAULT 0,
  "ai_calls" INTEGER NOT NULL DEFAULT 0,
  "images_cropped" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "menu_import_usage_daily_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "menu_imports"
  ADD CONSTRAINT "menu_imports_restaurant_id_fkey"
  FOREIGN KEY ("restaurant_id") REFERENCES "restaurants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "menu_imports"
  ADD CONSTRAINT "menu_imports_created_by_fkey"
  FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "menu_import_source_files"
  ADD CONSTRAINT "menu_import_source_files_import_id_fkey"
  FOREIGN KEY ("import_id") REFERENCES "menu_imports"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "menu_import_source_files"
  ADD CONSTRAINT "menu_import_source_files_restaurant_id_fkey"
  FOREIGN KEY ("restaurant_id") REFERENCES "restaurants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "menu_import_source_files"
  ADD CONSTRAINT "menu_import_source_files_media_asset_id_fkey"
  FOREIGN KEY ("media_asset_id") REFERENCES "media_assets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "menu_import_pages"
  ADD CONSTRAINT "menu_import_pages_import_id_fkey"
  FOREIGN KEY ("import_id") REFERENCES "menu_imports"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "menu_import_pages"
  ADD CONSTRAINT "menu_import_pages_source_file_id_fkey"
  FOREIGN KEY ("source_file_id") REFERENCES "menu_import_source_files"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "menu_import_pages"
  ADD CONSTRAINT "menu_import_pages_restaurant_id_fkey"
  FOREIGN KEY ("restaurant_id") REFERENCES "restaurants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "menu_import_jobs"
  ADD CONSTRAINT "menu_import_jobs_import_id_fkey"
  FOREIGN KEY ("import_id") REFERENCES "menu_imports"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "menu_import_jobs"
  ADD CONSTRAINT "menu_import_jobs_restaurant_id_fkey"
  FOREIGN KEY ("restaurant_id") REFERENCES "restaurants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "menu_import_jobs"
  ADD CONSTRAINT "menu_import_jobs_source_file_id_fkey"
  FOREIGN KEY ("source_file_id") REFERENCES "menu_import_source_files"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "menu_import_jobs"
  ADD CONSTRAINT "menu_import_jobs_page_id_fkey"
  FOREIGN KEY ("page_id") REFERENCES "menu_import_pages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "menu_import_draft_categories"
  ADD CONSTRAINT "menu_import_draft_categories_import_id_fkey"
  FOREIGN KEY ("import_id") REFERENCES "menu_imports"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "menu_import_draft_categories"
  ADD CONSTRAINT "menu_import_draft_categories_restaurant_id_fkey"
  FOREIGN KEY ("restaurant_id") REFERENCES "restaurants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "menu_import_draft_products"
  ADD CONSTRAINT "menu_import_draft_products_import_id_fkey"
  FOREIGN KEY ("import_id") REFERENCES "menu_imports"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "menu_import_draft_products"
  ADD CONSTRAINT "menu_import_draft_products_restaurant_id_fkey"
  FOREIGN KEY ("restaurant_id") REFERENCES "restaurants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "menu_import_draft_products"
  ADD CONSTRAINT "menu_import_draft_products_draft_category_id_fkey"
  FOREIGN KEY ("draft_category_id") REFERENCES "menu_import_draft_categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "menu_import_draft_products"
  ADD CONSTRAINT "menu_import_draft_products_cropped_image_asset_id_fkey"
  FOREIGN KEY ("cropped_image_asset_id") REFERENCES "media_assets"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "menu_import_draft_products"
  ADD CONSTRAINT "menu_import_draft_products_published_product_id_fkey"
  FOREIGN KEY ("published_product_id") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "menu_import_draft_products"
  ADD CONSTRAINT "menu_import_draft_products_duplicate_of_id_fkey"
  FOREIGN KEY ("duplicate_of_id") REFERENCES "menu_import_draft_products"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "menu_import_usage_daily"
  ADD CONSTRAINT "menu_import_usage_daily_restaurant_id_fkey"
  FOREIGN KEY ("restaurant_id") REFERENCES "restaurants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE UNIQUE INDEX "menu_import_source_files_import_id_content_hash_key"
  ON "menu_import_source_files"("import_id", "content_hash");
CREATE INDEX "menu_import_source_files_restaurant_id_import_id_idx"
  ON "menu_import_source_files"("restaurant_id", "import_id");

CREATE UNIQUE INDEX "menu_import_pages_source_file_id_page_index_key"
  ON "menu_import_pages"("source_file_id", "page_index");
CREATE INDEX "menu_import_pages_restaurant_id_import_id_idx"
  ON "menu_import_pages"("restaurant_id", "import_id");

CREATE UNIQUE INDEX "menu_import_jobs_import_id_idempotency_key_key"
  ON "menu_import_jobs"("import_id", "idempotency_key");
CREATE INDEX "menu_import_jobs_status_locked_at_created_at_idx"
  ON "menu_import_jobs"("status", "locked_at", "created_at");
CREATE INDEX "menu_import_jobs_restaurant_id_import_id_idx"
  ON "menu_import_jobs"("restaurant_id", "import_id");

CREATE UNIQUE INDEX "menu_import_draft_categories_import_id_fingerprint_key"
  ON "menu_import_draft_categories"("import_id", "fingerprint");
CREATE INDEX "menu_import_draft_categories_restaurant_id_import_id_idx"
  ON "menu_import_draft_categories"("restaurant_id", "import_id");

CREATE UNIQUE INDEX "menu_import_draft_products_import_id_fingerprint_key"
  ON "menu_import_draft_products"("import_id", "fingerprint");
CREATE INDEX "menu_import_draft_products_restaurant_id_import_id_status_idx"
  ON "menu_import_draft_products"("restaurant_id", "import_id", "status");

CREATE UNIQUE INDEX "menu_import_usage_daily_restaurant_id_day_key"
  ON "menu_import_usage_daily"("restaurant_id", "day");

CREATE INDEX "menu_imports_restaurant_id_created_at_idx"
  ON "menu_imports"("restaurant_id", "created_at");
CREATE INDEX "menu_imports_restaurant_id_status_idx"
  ON "menu_imports"("restaurant_id", "status");

-- Tenant RLS
ALTER TABLE menu_imports ENABLE ROW LEVEL SECURITY;
ALTER TABLE menu_imports FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS menu_imports_tenant_isolation ON menu_imports;
CREATE POLICY menu_imports_tenant_isolation ON menu_imports
  FOR ALL
  USING (
    current_setting('app.is_platform', true) = 'true'
    OR restaurant_id::text = NULLIF(current_setting('app.restaurant_id', true), '')
  )
  WITH CHECK (
    current_setting('app.is_platform', true) = 'true'
    OR restaurant_id::text = NULLIF(current_setting('app.restaurant_id', true), '')
  );

ALTER TABLE menu_import_source_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE menu_import_source_files FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS menu_import_source_files_tenant_isolation ON menu_import_source_files;
CREATE POLICY menu_import_source_files_tenant_isolation ON menu_import_source_files
  FOR ALL
  USING (
    current_setting('app.is_platform', true) = 'true'
    OR restaurant_id::text = NULLIF(current_setting('app.restaurant_id', true), '')
  )
  WITH CHECK (
    current_setting('app.is_platform', true) = 'true'
    OR restaurant_id::text = NULLIF(current_setting('app.restaurant_id', true), '')
  );

ALTER TABLE menu_import_pages ENABLE ROW LEVEL SECURITY;
ALTER TABLE menu_import_pages FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS menu_import_pages_tenant_isolation ON menu_import_pages;
CREATE POLICY menu_import_pages_tenant_isolation ON menu_import_pages
  FOR ALL
  USING (
    current_setting('app.is_platform', true) = 'true'
    OR restaurant_id::text = NULLIF(current_setting('app.restaurant_id', true), '')
  )
  WITH CHECK (
    current_setting('app.is_platform', true) = 'true'
    OR restaurant_id::text = NULLIF(current_setting('app.restaurant_id', true), '')
  );

ALTER TABLE menu_import_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE menu_import_jobs FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS menu_import_jobs_tenant_isolation ON menu_import_jobs;
CREATE POLICY menu_import_jobs_tenant_isolation ON menu_import_jobs
  FOR ALL
  USING (
    current_setting('app.is_platform', true) = 'true'
    OR restaurant_id::text = NULLIF(current_setting('app.restaurant_id', true), '')
  )
  WITH CHECK (
    current_setting('app.is_platform', true) = 'true'
    OR restaurant_id::text = NULLIF(current_setting('app.restaurant_id', true), '')
  );

ALTER TABLE menu_import_draft_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE menu_import_draft_categories FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS menu_import_draft_categories_tenant_isolation ON menu_import_draft_categories;
CREATE POLICY menu_import_draft_categories_tenant_isolation ON menu_import_draft_categories
  FOR ALL
  USING (
    current_setting('app.is_platform', true) = 'true'
    OR restaurant_id::text = NULLIF(current_setting('app.restaurant_id', true), '')
  )
  WITH CHECK (
    current_setting('app.is_platform', true) = 'true'
    OR restaurant_id::text = NULLIF(current_setting('app.restaurant_id', true), '')
  );

ALTER TABLE menu_import_draft_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE menu_import_draft_products FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS menu_import_draft_products_tenant_isolation ON menu_import_draft_products;
CREATE POLICY menu_import_draft_products_tenant_isolation ON menu_import_draft_products
  FOR ALL
  USING (
    current_setting('app.is_platform', true) = 'true'
    OR restaurant_id::text = NULLIF(current_setting('app.restaurant_id', true), '')
  )
  WITH CHECK (
    current_setting('app.is_platform', true) = 'true'
    OR restaurant_id::text = NULLIF(current_setting('app.restaurant_id', true), '')
  );

ALTER TABLE menu_import_usage_daily ENABLE ROW LEVEL SECURITY;
ALTER TABLE menu_import_usage_daily FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS menu_import_usage_daily_tenant_isolation ON menu_import_usage_daily;
CREATE POLICY menu_import_usage_daily_tenant_isolation ON menu_import_usage_daily
  FOR ALL
  USING (
    current_setting('app.is_platform', true) = 'true'
    OR restaurant_id::text = NULLIF(current_setting('app.restaurant_id', true), '')
  )
  WITH CHECK (
    current_setting('app.is_platform', true) = 'true'
    OR restaurant_id::text = NULLIF(current_setting('app.restaurant_id', true), '')
  );
