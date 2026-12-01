# Database Design — Multi-Tenant Restaurant SaaS

> **Status:** Implemented schema through user Phase 9 (`offers`, `offer_products`, plans/features).  
> **Engine:** PostgreSQL (Supabase-compatible)  
> **ORM:** Prisma (migration owner)  
> **Last updated:** 2026-12-01

---

## 1. Design principles

1. **Shared database, shared schema** for all restaurants (tenants).
2. Every tenant-owned row carries `restaurant_id` (UUID FK → `restaurants.id`).
3. Prefer **UUID** primary keys (`gen_random_uuid()`).
4. Prefer **timestamptz** for all timestamps.
5. Money stored as **integer minor units** + `currency` (`CHAR(3)` ISO 4217).
6. User-facing catalog text stored as **JSONB i18n maps** `{ "ar": "...", "en": "..." }`.
7. Soft deletes (`deleted_at`) for catalog entities that may appear on historical orders.
8. Immutable-ish order snapshots: order line items copy name/price at order time.
9. Prisma owns migrations; Supabase RLS policies maintained as SQL migrations alongside Prisma (Assumption **D1**).

### Assumptions

| ID | Assumption |
|----|------------|
| D1 | RLS SQL lives in `packages/prisma/sql/` or Prisma migration folders as raw SQL. |
| D2 | Default currency per restaurant; platform may support multi-currency later — MVP is single currency per restaurant. |
| D3 | One restaurant = one tenant. Multi-branch chains are multiple restaurants under one billing account (**future** `organizations` table — not MVP). |
| D4 | Super-admins are platform users with `role = SUPER_ADMIN` and **null** `restaurant_id`. |
| D5 | Customers are not first-class users at MVP; orders store optional contact fields. |

---

## 2. Entity overview

### Platform / tenancy

- `users`
- `restaurants`
- `restaurant_members` (user ↔ restaurant + role)
- `subscription_plans`
- `subscriptions`
- `feature_definitions`
- `plan_features`
- `restaurant_feature_overrides`

### Catalog

- `categories`
- `products`
- `product_option_groups` (optional MVP+)
- `product_options` (optional MVP+)
- `media_assets`

### Floor / QR

- `dining_tables`
- `qr_tokens`

### Commerce

- `offers`
- `offer_products` (optional targeting)
- `orders`
- `order_items`
- `order_status_events`

### Ops

- `audit_logs` (security-sensitive actions)
- `idempotency_keys`

---

## 3. Table specifications

### 3.1 `users`

| Column | Type | Notes |
|--------|------|-------|
| id | UUID PK | |
| email | CITEXT UNIQUE | Login identity |
| password_hash | TEXT | Argon2id; null if future SSO-only |
| full_name | TEXT | |
| role | ENUM | `SUPER_ADMIN` \| `PLATFORM_SUPPORT` \| `RESTAURANT_OWNER` \| `RESTAURANT_MANAGER` \| `RESTAURANT_STAFF` |
| is_active | BOOLEAN | default true |
| last_login_at | TIMESTAMPTZ | |
| created_at / updated_at | TIMESTAMPTZ | |

**Note:** Restaurant-scoped roles are also recorded in `restaurant_members` so a user could theoretically belong to multiple restaurants later. MVP may enforce one membership.

### 3.2 `restaurants`

| Column | Type | Notes |
|--------|------|-------|
| id | UUID PK | tenant id |
| slug | CITEXT UNIQUE | public URL key |
| name_i18n | JSONB | `{ar,en}` |
| description_i18n | JSONB | nullable |
| logo_asset_id | UUID FK | nullable → media_assets |
| timezone | TEXT | IANA, e.g. `Africa/Cairo` |
| default_locale | TEXT | `ar` \| `en` |
| currency | CHAR(3) | e.g. `EGP`, `AED` |
| is_active | BOOLEAN | |
| settings | JSONB | branding, tax labels, order rules |
| created_at / updated_at / deleted_at | TIMESTAMPTZ | |

### 3.3 `restaurant_members`

| Column | Type | Notes |
|--------|------|-------|
| id | UUID PK | |
| restaurant_id | UUID FK | ON DELETE CASCADE |
| user_id | UUID FK | ON DELETE CASCADE |
| member_role | ENUM | `OWNER` \| `MANAGER` \| `STAFF` |
| created_at | TIMESTAMPTZ | |
| UNIQUE(restaurant_id, user_id) | | |

### 3.4 `subscription_plans`

| Column | Type | Notes |
|--------|------|-------|
| id | UUID PK | |
| code | TEXT UNIQUE | `FREE`, `STARTER`, `PRO` |
| name_i18n | JSONB | |
| price_minor | INT | |
| currency | CHAR(3) | |
| billing_period | ENUM | `MONTHLY` \| `YEARLY` \| `CUSTOM` |
| is_active | BOOLEAN | |
| limits | JSONB | max products, tables, etc. |

### 3.5 `subscriptions`

| Column | Type | Notes |
|--------|------|-------|
| id | UUID PK | |
| restaurant_id | UUID FK UNIQUE | one active subscription row; history via status + periods or future table |
| plan_id | UUID FK | |
| status | ENUM | `TRIALING` \| `ACTIVE` \| `PAST_DUE` \| `SUSPENDED` \| `CANCELED` |
| starts_at / ends_at | TIMESTAMPTZ | |
| created_at / updated_at | TIMESTAMPTZ | |

### 3.6 Feature flags

**`feature_definitions`:** `code` UNIQUE, `description`, `default_enabled`.

**`plan_features`:** `(plan_id, feature_id)` → enabled bool.

**`restaurant_feature_overrides`:** `(restaurant_id, feature_id)` → enabled bool (super-admin override).

Resolution order: override → plan → definition default.

### 3.7 `categories`

| Column | Type | Notes |
|--------|------|-------|
| id | UUID PK | |
| restaurant_id | UUID FK | indexed |
| name_i18n | JSONB | |
| description_i18n | JSONB | |
| sort_order | INT | |
| is_active | BOOLEAN | |
| created_at / updated_at / deleted_at | TIMESTAMPTZ | |

### 3.8 `products`

| Column | Type | Notes |
|--------|------|-------|
| id | UUID PK | |
| restaurant_id | UUID FK | |
| category_id | UUID FK | |
| name_i18n | JSONB | |
| description_i18n | JSONB | |
| price_minor | INT | base price |
| image_asset_id | UUID FK | nullable |
| is_available | BOOLEAN | |
| sort_order | INT | |
| allergens | JSONB | optional list |
| created_at / updated_at / deleted_at | TIMESTAMPTZ | |

Index: `(restaurant_id, category_id, sort_order)` WHERE `deleted_at IS NULL`.

### 3.9 `media_assets`

| Column | Type | Notes |
|--------|------|-------|
| id | UUID PK | |
| restaurant_id | UUID FK | nullable for platform assets |
| object_key | TEXT | R2 key |
| public_url | TEXT | |
| mime_type | TEXT | |
| byte_size | INT | |
| purpose | ENUM | `PRODUCT` \| `LOGO` \| `CATEGORY` \| `OTHER` |
| created_by | UUID FK | users |
| created_at | TIMESTAMPTZ | |

### 3.10 `dining_tables`

| Column | Type | Notes |
|--------|------|-------|
| id | UUID PK | |
| restaurant_id | UUID FK | |
| code | TEXT | human code e.g. `T-12`; unique per restaurant |
| name_i18n | JSONB | optional |
| seats | INT | nullable |
| is_active | BOOLEAN | |
| created_at / updated_at / deleted_at | TIMESTAMPTZ | |
| UNIQUE(restaurant_id, code) | | |

### 3.11 `qr_tokens`

| Column | Type | Notes |
|--------|------|-------|
| id | UUID PK | = `jti` claim |
| restaurant_id | UUID FK | |
| table_id | UUID FK | |
| token_hash | TEXT UNIQUE | HMAC/SHA-256 of secret token; **never store raw token** |
| status | ENUM | `ACTIVE` \| `ROTATED` \| `REVOKED` \| `EXPIRED` |
| expires_at | TIMESTAMPTZ | nullable = no absolute expiry; rotation still required |
| rotated_from_id | UUID FK | nullable self-FK |
| last_used_at | TIMESTAMPTZ | |
| use_count | INT | |
| created_by | UUID FK | |
| created_at / updated_at | TIMESTAMPTZ | |

Public QR encodes opaque token string; API hashes and looks up `token_hash`.

### 3.12 `offers`

| Column | Type | Notes |
|--------|------|-------|
| id | UUID PK | |
| restaurant_id | UUID FK | |
| kind | ENUM | `DISCOUNT` \| `COMBO` |
| title_i18n | JSONB | |
| description_i18n | JSONB | |
| discount_type | ENUM | `PERCENT` \| `FIXED_MINOR` |
| discount_value | INT | percent points or minor units |
| original_price_minor | INT | combo display / eligibility |
| discounted_price_minor | INT | combo applied price |
| starts_at / ends_at | TIMESTAMPTZ | |
| active_days | JSONB | optional `[0..6]` weekdays |
| active_time_start / active_time_end | TEXT | optional `HH:mm` local window |
| is_active | BOOLEAN | |
| min_order_minor | INT | nullable |
| created_at / updated_at / deleted_at | TIMESTAMPTZ | |

Indexes: `(restaurant_id, is_active, starts_at)`, `(restaurant_id, kind, is_active)`.

**`offer_products`:** `(offer_id, product_id)` PK, `quantity`, `sort_order` — combo membership / targeting.

### 3.13 `orders`

| Column | Type | Notes |
|--------|------|-------|
| id | UUID PK | |
| restaurant_id | UUID FK | |
| table_id | UUID FK | |
| qr_token_id | UUID FK | audit trail of entry token |
| public_code | TEXT | short human code unique per restaurant |
| status | ENUM | see §4 |
| customer_name | TEXT | nullable |
| customer_phone | TEXT | nullable |
| notes | TEXT | nullable |
| currency | CHAR(3) | snapshotted |
| subtotal_minor | INT | |
| discount_minor | INT | |
| total_minor | INT | |
| offer_id | UUID FK | nullable |
| placed_at | TIMESTAMPTZ | |
| accepted_at / ready_at / served_at / canceled_at | TIMESTAMPTZ | nullable |
| cancel_reason | TEXT | |
| created_at / updated_at | TIMESTAMPTZ | |

Indexes:

- `(restaurant_id, status, placed_at DESC)`
- `(restaurant_id, public_code)` UNIQUE
- `(table_id, placed_at DESC)`

### 3.14 `order_items`

| Column | Type | Notes |
|--------|------|-------|
| id | UUID PK | |
| order_id | UUID FK | CASCADE |
| restaurant_id | UUID FK | denormalized for RLS/isolation |
| product_id | UUID FK | nullable if product deleted |
| name_snapshot_i18n | JSONB | |
| unit_price_minor | INT | |
| quantity | INT | > 0 |
| line_total_minor | INT | |
| notes | TEXT | |
| created_at | TIMESTAMPTZ | |

### 3.15 `order_status_events`

Append-only status history for audit and realtime debugging.

| Column | Type | Notes |
|--------|------|-------|
| id | UUID PK | |
| order_id | UUID FK | |
| restaurant_id | UUID FK | |
| from_status | ENUM | nullable for create |
| to_status | ENUM | |
| actor_user_id | UUID FK | nullable (system/customer) |
| note | TEXT | |
| created_at | TIMESTAMPTZ | |

### 3.16 `audit_logs`

| Column | Type | Notes |
|--------|------|-------|
| id | UUID PK | |
| restaurant_id | UUID | nullable for platform actions |
| actor_user_id | UUID | |
| action | TEXT | e..g. `QR_ROTATE`, `MEMBER_INVITE` |
| resource_type | TEXT | |
| resource_id | UUID | |
| meta | JSONB | no secrets |
| ip | INET | |
| created_at | TIMESTAMPTZ | |

### 3.17 `idempotency_keys`

| Column | Type | Notes |
|--------|------|-------|
| id | UUID PK | |
| restaurant_id | UUID | |
| key | TEXT | |
| request_hash | TEXT | |
| response_body | JSONB | |
| status_code | INT | |
| created_at | TIMESTAMPTZ | |
| UNIQUE(restaurant_id, key) | | |

---

## 4. Order status machine (MVP proposal)

```text
PENDING → ACCEPTED → PREPARING → READY → SERVED
    │         │          │         │
    └─────────┴──────────┴─────────┴──→ CANCELED
```

| Status | Who can transition |
|--------|--------------------|
| PENDING | System on create |
| ACCEPTED | Staff |
| PREPARING | Staff |
| READY | Staff |
| SERVED | Staff |
| CANCELED | Staff (or auto-rules later) |

**Assumption D6:** Customers may cancel via tracking token **only while `PENDING`**. After acceptance, staff cancel/reject on the admin board; guests ask staff for changes.

---

## 5. Relationships (textual)

- Restaurant **1—N** members, categories, products, tables, qr_tokens, offers, orders, media.
- Category **1—N** products.
- Table **1—N** qr_tokens (active token usually 1; history retained).
- Table **1—N** orders.
- Order **1—N** order_items, order_status_events.
- Plan **1—N** subscriptions; plan **N—N** features via plan_features.
- User **N—N** restaurants via restaurant_members.

---

## 6. Mermaid ERD

```mermaid
erDiagram
  users ||--o{ restaurant_members : has
  restaurants ||--o{ restaurant_members : has
  restaurants ||--o| subscriptions : has
  subscription_plans ||--o{ subscriptions : covers
  subscription_plans ||--o{ plan_features : includes
  feature_definitions ||--o{ plan_features : defines
  restaurants ||--o{ restaurant_feature_overrides : overrides
  feature_definitions ||--o{ restaurant_feature_overrides : defines

  restaurants ||--o{ categories : owns
  restaurants ||--o{ products : owns
  categories ||--o{ products : contains
  restaurants ||--o{ media_assets : owns
  products }o--o| media_assets : image

  restaurants ||--o{ dining_tables : owns
  dining_tables ||--o{ qr_tokens : encoded_by
  restaurants ||--o{ qr_tokens : owns

  restaurants ||--o{ offers : owns
  restaurants ||--o{ orders : receives
  dining_tables ||--o{ orders : placed_at
  qr_tokens ||--o{ orders : entered_via
  offers ||--o{ orders : applied
  orders ||--|{ order_items : contains
  products ||--o{ order_items : referenced
  orders ||--o{ order_status_events : history
  users ||--o{ order_status_events : actor
  users ||--o{ audit_logs : performs
  restaurants ||--o{ audit_logs : scoped

  users {
    uuid id PK
    citext email UK
    text password_hash
    text role
    boolean is_active
  }

  restaurants {
    uuid id PK
    citext slug UK
    jsonb name_i18n
    text timezone
    char currency
    boolean is_active
  }

  restaurant_members {
    uuid id PK
    uuid restaurant_id FK
    uuid user_id FK
    text member_role
  }

  subscription_plans {
    uuid id PK
    text code UK
    int price_minor
    jsonb limits
  }

  subscriptions {
    uuid id PK
    uuid restaurant_id FK
    uuid plan_id FK
    text status
  }

  feature_definitions {
    uuid id PK
    text code UK
  }

  plan_features {
    uuid plan_id FK
    uuid feature_id FK
    boolean enabled
  }

  restaurant_feature_overrides {
    uuid restaurant_id FK
    uuid feature_id FK
    boolean enabled
  }

  categories {
    uuid id PK
    uuid restaurant_id FK
    jsonb name_i18n
    int sort_order
  }

  products {
    uuid id PK
    uuid restaurant_id FK
    uuid category_id FK
    jsonb name_i18n
    int price_minor
    boolean is_available
  }

  media_assets {
    uuid id PK
    uuid restaurant_id FK
    text object_key
    text public_url
  }

  dining_tables {
    uuid id PK
    uuid restaurant_id FK
    text code
    boolean is_active
  }

  qr_tokens {
    uuid id PK
    uuid restaurant_id FK
    uuid table_id FK
    text token_hash UK
    text status
    timestamptz expires_at
  }

  offers {
    uuid id PK
    uuid restaurant_id FK
    text discount_type
    int discount_value
  }

  orders {
    uuid id PK
    uuid restaurant_id FK
    uuid table_id FK
    uuid qr_token_id FK
    text public_code
    text status
    int total_minor
  }

  order_items {
    uuid id PK
    uuid order_id FK
    uuid restaurant_id FK
    uuid product_id FK
    int quantity
    int line_total_minor
  }

  order_status_events {
    uuid id PK
    uuid order_id FK
    uuid restaurant_id FK
    text to_status
  }

  audit_logs {
    uuid id PK
    uuid restaurant_id
    uuid actor_user_id
    text action
  }
```

---

## 7. Prisma modeling notes

- Use Prisma enums matching Postgres enums.
- Map JSONB with `Json` type; validate shape in Zod at boundaries.
- Enable `citext` extension in migration 0.
- Use `@@index` for all `(restaurant_id, …)` access paths.
- Soft delete: application middleware or explicit `deleted_at: null` filters — never rely on client alone.
- Consider Prisma multi-schema later only if platform vs tenant split is required (not MVP).

### Example tenant-safe product query (conceptual)

```ts
prisma.product.findMany({
  where: {
    restaurantId: ctx.restaurantId,
    deletedAt: null,
    isAvailable: true,
  },
  orderBy: [{ sortOrder: 'asc' }],
});
```

---

## 8. Supabase-specific considerations

| Topic | Approach |
|-------|----------|
| Auth tables | **Do not** use Supabase Auth tables for MVP if ADR-3 = Nest JWT; keep auth in `users`. |
| Realtime | Enable Realtime on a dedicated `realtime_outbox` table **or** on `orders` with RLS; prefer **outbox** to minimize exposed columns (Assumption **D7**). |
| Connection | NestJS uses pooled connection string (Supabase pooler / PgBouncer transaction mode — verify Prisma compatibility; may need session mode for migrations). |
| Migrations | Run Prisma migrate with direct (non-pooler) URL. |

### Recommended `realtime_outbox` (optional hardening)

| Column | Type |
|--------|------|
| id | UUID PK |
| restaurant_id | UUID |
| channel | TEXT |
| event_type | TEXT |
| payload | JSONB (non-sensitive ids only) |
| created_at | TIMESTAMPTZ |

Nest inserts outbox row in same transaction as order change → Realtime fans out → RLS restricts `SELECT` to matching restaurant JWT claim.

---

## 9. Indexing & performance checklist

- All FK columns indexed.
- Partial indexes for active catalog: `WHERE deleted_at IS NULL AND is_active = true`.
- `qr_tokens.token_hash` unique btree.
- Orders hot path: composite `(restaurant_id, status, placed_at DESC)`.
- Avoid unbounded JSONB growth in `settings` / `audit_logs.meta`.
- Archive strategy for orders older than N months (Phase later).

---

## 10. Seed data (Phase 1+)

1. Super admin user.
2. Subscription plans + feature definitions.
3. Demo restaurant + owner membership.
4. Sample categories/products/tables + one active QR token (dev only).

---

## 11. Open schema questions

1. Confirm organization/multi-branch model (D3).
2. Confirm order status set (D6) and whether `DELIVERED` / takeaway exists.
3. Product modifiers (size, extras) in MVP or Phase 2?
4. Tax / service charge fields on orders?
5. Outbox table (D7) vs Realtime on `orders` directly?

---

## Related documents

- [`ARCHITECTURE.md`](./ARCHITECTURE.md)
- [`SECURITY.md`](./SECURITY.md)
- [`IMPLEMENTATION_PLAN.md`](./IMPLEMENTATION_PLAN.md)
