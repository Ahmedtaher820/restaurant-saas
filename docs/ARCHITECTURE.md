# Architecture — Multi-Tenant Restaurant SaaS (QR Ordering)

> **Status:** Architecture proposal — awaiting review before Phase 1 implementation.  
> **Scope:** Design only. No application feature code in this phase.  
> **Last updated:** 2026-03-01

---

## 1. Repository inspection summary

### 1.1 What exists today

| Area | Finding |
|------|---------|
| Stack | Nuxt 4 + Vue 3 + TypeScript + Tailwind + Pinia + Nuxt i18n + Vite PWA |
| Domain | Marketing / WhatsApp-first UAE delivery site (**Mashawirk / مشاويرك**) |
| Backend | No NestJS API, no Prisma, no Supabase, no ordering domain |
| Auth / tenancy | None |
| Docs | Marketing brief, SEO, deploy notes under `docs/` |
| Locales | `ar` (default RTL) + `en` (LTR) — reusable *concept*, not reusable structure |

### 1.2 Implication for this initiative

The current repository is **not** the Restaurant SaaS application described in the requirements. It is a separate marketing product.

**Assumption A1 (needs confirmation):** This architecture documents a **new greenfield monorepo** that will either:

1. Replace the current Nuxt app in this Git repository over time, or  
2. Live in a **new repository** dedicated to the Restaurant SaaS.

Until confirmed, all paths below assume option (1) with a temporary coexistence strategy (see §12). Existing Nuxt files must **not** be deleted or modified as part of this architecture phase.

---

## 2. Product surfaces

| Surface | Audience | Primary jobs |
|---------|----------|--------------|
| **Public customer web** | Diners (anonymous / session) | Scan QR → digital menu → cart → place order → order status |
| **Restaurant Admin** | Restaurant staff / owners | Menu, products, tables, QR codes, offers, live orders |
| **Super Admin** | Platform operators | Restaurants, admins, subscriptions, feature flags |

All three surfaces share one backend API and one PostgreSQL database with strict tenant isolation.

---

## 3. Technology stack (locked)

| Layer | Choice | Notes |
|-------|--------|-------|
| Frontend | Next.js (App Router), React, TypeScript `strict` | Latest stable at scaffold time |
| Server state | TanStack Query | HTTP cache, mutations, invalidation |
| Client state | Zustand | Cart, UI prefs, ephemeral session |
| Backend | NestJS (Node.js), TypeScript `strict` | Modular monolith first |
| Database | Supabase PostgreSQL | Managed Postgres + Realtime |
| ORM | Prisma | Single schema source of truth |
| Realtime | Supabase Realtime | Order events to admin dashboards |
| Images | Cloudflare R2 | Presigned uploads; CDN-friendly public URLs |
| API docs | Swagger (OpenAPI via NestJS) | `/api/docs` in non-prod / gated prod |

### 3.1 Explicit non-goals (this design)

- No microservices at launch (modular NestJS monolith).
- No GraphQL at launch (REST + OpenAPI).
- No payment gateway in Phase 1–3 (cash / pay-at-table; payments documented as later phase).
- No native mobile apps (responsive web first).

---

## 4. High-level system architecture

```text
┌──────────────────────────────────────────────────────────────────────────┐
│                         Next.js App (apps/web)                            │
│  (public) /r/[slug]  │  (admin) /admin/*  │  (platform) /super-admin/*   │
│  TanStack Query + Zustand + next-intl (ar/en, RTL/LTR)                    │
└───────────────┬──────────────────────┬───────────────────┬───────────────┘
                │ HTTPS REST           │ HTTPS REST        │
                │ (+ cookie/JWT)       │                   │
                ▼                      ▼                   ▼
┌──────────────────────────────────────────────────────────────────────────┐
│                         NestJS API (apps/api)                             │
│  Auth │ Tenants │ Menu │ Tables/QR │ Orders │ Offers │ Billing │ Media   │
│  Guards: JwtAuth + Roles + TenantContext + FeatureFlags                   │
└───────────────┬──────────────────────┬───────────────────┬───────────────┘
                │ Prisma               │ Service role /    │ Presigned URL
                ▼                      │ channel auth      ▼
┌──────────────────────────┐  ┌────────┴────────┐  ┌──────────────────────┐
│ Supabase PostgreSQL      │  │ Supabase        │  │ Cloudflare R2        │
│ + RLS policies           │  │ Realtime        │  │ product images       │
└──────────────────────────┘  └─────────────────┘  └──────────────────────┘
```

### 4.1 Request flow (customer order)

1. Diner opens `/q/{token}` (or `/r/{slug}/t/{tableCode}?t=...`).
2. NestJS validates QR token → resolves `restaurantId` + `tableId` → issues short-lived **order session**.
3. Client loads menu via public tenant-scoped endpoints.
4. Cart lives in Zustand (client); checkout POST creates `Order` + `OrderItem`s.
5. API inserts order; triggers Realtime broadcast on restaurant private channel.
6. Admin dashboard subscribed to channel receives new-order event; TanStack Query invalidates order lists.

---

## 5. Repository / monorepo layout

**Assumption A2:** pnpm workspaces + Turborepo (or Nx) for task orchestration.

```text
/
├── apps/
│   ├── web/                          # Next.js App Router
│   └── api/                          # NestJS
├── packages/
│   ├── shared/                       # Shared Zod schemas, DTOs, enums, i18n keys helpers
│   ├── tsconfig/                     # Shared TS configs
│   ├── eslint-config/                # Shared ESLint flat configs
│   └── prisma/                       # Prisma schema, migrations, seed (optional package)
├── docs/
│   ├── ARCHITECTURE.md               # this file
│   ├── DATABASE.md
│   ├── SECURITY.md
│   └── IMPLEMENTATION_PLAN.md
├── .github/workflows/                # CI: lint, typecheck, test, build
├── package.json
├── pnpm-workspace.yaml
└── turbo.json
```

---

## 6. Frontend architecture (`apps/web`)

### 6.1 Folder structure

```text
apps/web/
├── app/
│   ├── [locale]/                    # ar | en
│   │   ├── (public)/                 # Customer experience
│   │   │   ├── layout.tsx
│   │   │   ├── page.tsx              # marketing landing (optional)
│   │   │   ├── q/[token]/page.tsx   # QR entry → validate → redirect
│   │   │   └── r/[restaurantSlug]/
│   │   │       ├── menu/page.tsx
│   │   │       ├── cart/page.tsx
│   │   │       └── order/[orderId]/page.tsx
│   │   ├── (admin)/
│   │   │   ├── layout.tsx            # auth gate + restaurant shell
│   │   │   └── admin/
│   │   │       ├── dashboard/page.tsx
│   │   │       ├── menu/...
│   │   │       ├── products/...
│   │   │       ├── tables/...
│   │   │       ├── qr-codes/...
│   │   │       ├── offers/...
│   │   │       └── orders/...
│   │   └── (platform)/
│   │       ├── layout.tsx            # super-admin gate
│   │       └── super-admin/
│   │           ├── restaurants/...
│   │           ├── administrators/...
│   │           ├── subscriptions/...
│   │           └── features/...
│   ├── api/                          # Next.js Route Handlers sparingly (BFF only if needed)
│   ├── layout.tsx
│   └── globals.css
├── components/
│   ├── ui/                           # design-system primitives
│   ├── public/
│   ├── admin/
│   └── platform/
├── features/                         # feature-sliced UI + hooks colocated
│   ├── menu/
│   ├── cart/
│   ├── orders/
│   ├── tables/
│   └── auth/
├── lib/
│   ├── api-client.ts                 # typed fetch wrapper
│   ├── query-keys.ts
│   └── realtime.ts                   # Supabase client (browser, limited keys)
├── stores/                           # Zustand
│   ├── cart-store.ts
│   ├── ui-store.ts
│   └── session-store.ts              # order session token (non-cookie mirror)
├── messages/                         # next-intl
│   ├── ar.json
│   └── en.json
├── middleware.ts                     # locale + auth redirects
└── package.json
```

### 6.2 State strategy

| Concern | Tool | Rationale |
|---------|------|-----------|
| Menu, orders, products, tables | TanStack Query | Server truth, caching, realtime invalidation |
| Cart, locale preference (client), wizard UI | Zustand | Ephemeral, fast, no server round-trip |
| Auth session (admin/super-admin) | HTTP-only cookies + lightweight React context | XSS-resistant tokens |
| Order session (customer) | HTTP-only cookie preferred; short TTL | Bound to table QR validation |

### 6.3 i18n / RTL

- Library: **next-intl** (App Router).
- Locales: `ar` (RTL), `en` (LTR).
- `dir` and `lang` set on `<html>` from locale segment.
- All user-facing strings via message catalogs; API error codes mapped to localized messages on the client.
- Menu content (product names/descriptions) stored as **localized JSON fields** in DB (see `DATABASE.md`).

### 6.4 Rendering model

| Surface | Strategy |
|---------|----------|
| Public menu | SSR/ISR where possible for SEO of restaurant slug pages; client hydration for cart |
| QR entry | Server validation preferred (secure cookie set) then redirect |
| Admin / Super Admin | Client-heavy SPA-like within App Router; auth-gated layouts |

---

## 7. Backend architecture (`apps/api`)

### 7.1 Folder structure

```text
apps/api/
├── src/
│   ├── main.ts
│   ├── app.module.ts
│   ├── config/
│   │   ├── configuration.ts
│   │   └── validation.schema.ts      # Zod/Joi env validation
│   ├── common/
│   │   ├── decorators/               # @CurrentUser, @TenantId, @Roles, @Public
│   │   ├── filters/
│   │   ├── guards/
│   │   ├── interceptors/
│   │   ├── pipes/
│   │   ├── dto/
│   │   └── utils/
│   ├── prisma/
│   │   ├── prisma.module.ts
│   │   └── prisma.service.ts
│   ├── modules/
│   │   ├── auth/
│   │   ├── users/
│   │   ├── tenants/                  # restaurants as tenants
│   │   ├── subscriptions/
│   │   ├── feature-flags/
│   │   ├── categories/
│   │   ├── products/
│   │   ├── tables/
│   │   ├── qr/
│   │   ├── offers/
│   │   ├── orders/
│   │   ├── media/                    # R2 signed URLs
│   │   ├── realtime/                 # channel token minting / webhooks if any
│   │   └── health/
│   └── swagger/
├── test/
├── nest-cli.json
└── package.json
```

### 7.2 Module boundaries and responsibilities

| Module | Responsibility | Does **not** own |
|--------|----------------|------------------|
| **auth** | Login, refresh, password reset, JWT issue/verify, role claims | User profile CRUD beyond auth fields |
| **users** | Admin/staff user records, invite, deactivate | Tenant billing |
| **tenants** | Restaurant lifecycle, slug, branding, timezone, locale defaults | Menu content |
| **subscriptions** | Plans, status, renewals (manual/Stripe later) | Feature evaluation runtime |
| **feature-flags** | Resolve enabled features per tenant/plan | UI rendering |
| **categories** | Menu categories per tenant | Products |
| **products** | Items, prices, availability, images metadata | Upload bytes (media module) |
| **tables** | Floor tables, codes, capacity, active state | Token crypto |
| **qr** | Token mint/rotate/revoke/validate, QR payload URLs | Table CRUD |
| **offers** | Discounts, time windows, applicability rules | Checkout totaling (orders orchestrates) |
| **orders** | Create/list/status transitions, totals, items | Payment capture (future) |
| **media** | R2 presign, delete, content-type allowlist | Product business rules |
| **realtime** | Mint Realtime auth tokens / document channel ACL | Order business logic |
| **health** | Liveness/readiness | — |

**Cross-cutting:** Every tenant-scoped module must apply `TenantContext` (see `SECURITY.md`). Super-admin routes use a separate guard path that may set `tenantId` explicitly when impersonating/managing a restaurant.

### 7.3 API style

- REST, versioned prefix: `/api/v1/...`
- DTOs validated with **class-validator** or **Zod** (Assumption A3: prefer **Zod** end-to-end with `nestjs-zod` for single schema reuse in `packages/shared`).
- Swagger tags mirror modules.
- Idempotency keys on `POST /orders` (header `Idempotency-Key`) to prevent double submits.

### 7.4 Suggested route groups (illustrative)

```text
Public (QR session or public read):
  GET  /api/v1/public/restaurants/:slug
  GET  /api/v1/public/restaurants/:slug/menu
  POST /api/v1/public/qr/validate
  POST /api/v1/public/orders
  GET  /api/v1/public/orders/:id

Restaurant Admin (JWT + RESTAURANT_* roles + tenant):
  /api/v1/admin/categories|products|tables|qr|offers|orders|media|settings

Super Admin (JWT + SUPER_ADMIN):
  /api/v1/platform/restaurants|users|subscriptions|features
```

---

## 8. Shared package (`packages/shared`)

- Enums: `OrderStatus`, `UserRole`, `SubscriptionStatus`, `Locale`
- Zod schemas for request/response contracts
- Error code constants (`ORDER_NOT_FOUND`, `QR_EXPIRED`, …)
- Pure helpers (money minor units, slugify rules)

Frontend and backend import the same contracts to avoid drift.

---

## 9. Data & storage overview

Details in `DATABASE.md`. Summary:

- Shared PostgreSQL with `restaurant_id` on all tenant rows.
- Prisma as migration owner.
- Supabase RLS as defense-in-depth for Realtime and any direct client reads.
- R2 stores binary assets; Postgres stores object keys + metadata only.

---

## 10. Realtime architecture (summary)

Details in `SECURITY.md` § Realtime.

- Channel naming: `restaurant:{restaurantId}:orders`
- Only NestJS service role / signed channel tokens authorize subscribe.
- Browser never uses the Supabase **service role** key.
- Admin clients subscribe after login; events are thin (`orderId`, `status`) → client refetches via API.

---

## 11. Media architecture

1. Admin requests `POST /admin/media/presign` with content type + purpose.
2. NestJS validates tenant quota/MIME → returns R2 presigned PUT URL + object key.
3. Client uploads directly to R2.
4. Client confirms `POST /admin/media/confirm` → Prisma `MediaAsset` row linked to product/category.

Public URLs via R2 custom domain or Cloudflare CDN; never expose write credentials to the browser.

---

## 12. Coexistence with existing Nuxt marketing site

**Assumption A4 (needs confirmation):**

| Option | Description |
|--------|-------------|
| **A4-a** | New monorepo folders (`apps/*`, `packages/*`) added alongside current Nuxt root; Nuxt remains until cutover |
| **A4-b** | New dedicated Git repository; this repo stays marketing-only |
| **A4-c** | Full replacement: Nuxt removed after SaaS MVP (destructive — not in this phase) |

This phase assumes **A4-a** documentation-only; no scaffold yet.

---

## 13. Quality attributes

| Attribute | Approach |
|-----------|----------|
| Security | Defense in depth: JWT + tenant guards + RLS + QR crypto (see `SECURITY.md`) |
| Extensibility | Nest modules + feature flags + plan entitlements |
| Performance | Indexed tenant queries, menu caching headers, TanStack cache, R2 CDN |
| Observability | Structured logging (pino), request IDs, OpenTelemetry hooks (Phase later) |
| i18n | Locale in URL; content localization in DB |

---

## 14. Architecture decision records (pending your review)

| ID | Decision | Recommendation | Alternatives |
|----|----------|----------------|--------------|
| ADR-1 | Monorepo | pnpm + Turborepo | Separate repos |
| ADR-2 | One Next.js app, route groups | `(public)` / `(admin)` / `(platform)` | Three Next apps |
| ADR-3 | Auth provider | NestJS-issued JWT (access + refresh) + Argon2 passwords | Supabase Auth only |
| ADR-4 | Multi-tenancy | Shared DB + `restaurant_id` + RLS | Schema-per-tenant |
| ADR-5 | Money | Integer **minor units** (e.g. fils/cents) + `currency` ISO code | Decimal strings |
| ADR-6 | Localization of catalog | `name_i18n` JSONB `{ar, en}` | Separate translation tables |
| ADR-7 | Customer identity | Anonymous order session via QR; optional phone later | Mandatory customer accounts |
| ADR-8 | Realtime payload | Event envelope + refetch | Push full order over Realtime |
| ADR-9 | API validation | Zod shared package | class-validator only |
| ADR-10 | QR token | Signed opaque token (HMAC) with jti + expiry + rotation | Plain table UUID in URL |

---

## 15. Open questions for stakeholder review

1. Confirm **A1/A4**: same repo vs new repo vs coexistence.
2. Target markets / default currency / timezone model (per-restaurant vs platform).
3. Order statuses required at MVP (proposed in `DATABASE.md`).
4. Is kitchen display / printer integration in scope for later phases?
5. Subscription billing: manual activation only at MVP, or Stripe from day one?
6. Customer phone / OTP required before placing order?
7. Soft delete vs hard delete for menu entities?

---

## 16. Related documents

- [`DATABASE.md`](./DATABASE.md) — schema, ERD, indexes  
- [`SECURITY.md`](./SECURITY.md) — isolation, authz, Realtime, QR  
- [`IMPLEMENTATION_PLAN.md`](./IMPLEMENTATION_PLAN.md) — standards, risks, phased roadmap  
