# Phase 7.5 — AI-Powered Menu Importer

## Goal

Restaurant owners upload **multiple menu images** and **multi-page PDFs**. The platform extracts structured draft menu data asynchronously, crops likely product photos, and never publishes without admin review.

## Provider choice

| Provider | When | Notes |
|----------|------|-------|
| **`stub`** (default) | local/dev/CI | Deterministic OCR-hint parser; never invents prices |
| **`openai`** (`gpt-4o`) | `MENU_IMPORT_PROVIDER=openai` + `OPENAI_API_KEY` | Vision JSON extraction; credentials stay on the API only |

**Pricing model (OpenAI GPT-4o vision):** billed per input/output tokens; images are tiled into input tokens. Control spend with:

- `MENU_IMPORT_MAX_FILES_PER_IMPORT`
- `MENU_IMPORT_MAX_FILE_BYTES`
- `MENU_IMPORT_MAX_PAGES_PER_FILE`
- `MENU_IMPORT_MAX_PAGES_PER_DAY`
- `MENU_IMPORT_MAX_CONCURRENT_JOBS`

Usage is tracked in `menu_import_usage_daily`.

The provider is injected behind `MENU_VISION_PROVIDER` so OCR/LLM vendors can be swapped without rewriting the import feature.

## Image detection & cropping

1. Vision extraction may return normalized bounding boxes (`x,y,width,height` in `0..1`).
2. Regions must be tagged `product_photo` with confidence ≥ `MENU_IMPORT_IMAGE_CONFIDENCE_MIN`.
3. `decorative`, `collage`, and `ambiguous` regions are **never** stored as confirmed product images.
4. Confirmed candidates are cropped with **sharp**, uploaded via the existing media storage layer (`MENU_IMPORT_CROP` purpose → local disk or **Cloudflare R2**), and linked to draft products with `imageAssociationConfidence`.

## End-to-end flow

1. **Create import** `POST /admin/menu-imports` → draft session (`OPEN`).
2. **Presign + upload** source files (images/PDF) → originals stored as `MENU_IMPORT_SOURCE` media assets (preserved for reference).
3. **Confirm file** enqueues `PARSE_FILE` job and returns immediately (HTTP does not wait for AI).
4. **Worker** (DB-backed poller):
   - PDF → rasterize pages (`pdfjs-dist` + `@napi-rs/canvas`)
   - Image → single page
   - `EXTRACT_PAGE` → vision/OCR provider
   - `DETECT_IMAGES` → crop product photos
   - `DEDUPE_FINALIZE` → fingerprint duplicates across pages/files
5. Import becomes **`NEEDS_REVIEW`** with draft categories/products + field confidences.
6. Admin **edits / approves / rejects** drafts in `/admin/menu-import`.
7. **Publish** creates live `categories` / `products` through existing `MenuService` (defaults to `isAvailable=false`). Missing prices/names **block** publish — the system never invents them.
8. **Retry** re-queues failed jobs; draft upserts are fingerprint-idempotent so retries do not duplicate products.

## Security

- OWNER/MANAGER only for mutations; STAFF can view.
- Strict `restaurantId` on every import/job/file/draft row + RLS policies.
- Object keys must stay under `restaurants/{restaurantId}/…`.
- AI keys never exposed to the web app.
- Cross-tenant GET/PATCH returns 404.
- Quotas reduce runaway cost / DoS via huge PDFs.

## Schema

See migration `20261201150000_menu_import` and Prisma models:

- `MenuImport`, `MenuImportSourceFile`, `MenuImportPage`, `MenuImportJob`
- `MenuImportDraftCategory`, `MenuImportDraftProduct`
- `MenuImportUsageDaily`
- `Product.attributes` (JSON) for sizes/variants/add-ons/combos from imports
