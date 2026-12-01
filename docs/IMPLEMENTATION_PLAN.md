# Implementation Plan — Multi-Tenant Restaurant SaaS

> **Status:** User Phases 1–9 implemented in monorepo (ordering, offers, platform, production prep docs).  
> **Last updated:** 2026-12-01

---

## 1. Coding standards

### 1.1 TypeScript

- `"strict": true` in all packages; enable `noUncheckedIndexedAccess` (recommended).
- Ban implicit `any`; ESLint `@typescript-eslint/no-explicit-any` as error.
- Prefer `unknown` + narrowing at boundaries.
- Shared types/schemas live in `packages/shared` — do not duplicate DTOs.

### 1.2 Naming

| Kind | Convention |
|------|------------|
| Files (TS/TSX) | `kebab-case.ts` / `kebab-case.tsx` |
| React components | `PascalCase` export |
| Nest modules/services | `PascalCase` class; file `orders.service.ts` |
| DB tables | `snake_case` plural |
| Prisma models | `PascalCase` singular (`DiningTable`) |
| Env vars | `SCREAMING_SNAKE_CASE` |
| Zod schemas | `createOrderSchema`, type `CreateOrderInput` |

### 1.3 NestJS

- One feature per module; export only needed providers.
- Controllers stay thin; business logic in services.
- No raw SQL in controllers; use Prisma (or repository helper).
- Every tenant-scoped service method accepts `restaurantId` from trusted context — never from unchecked body alone.
- Use dependency injection; avoid service locators.

### 1.4 Next.js / React

- App Router server components by default; mark client components explicitly.
- Feature folders under `features/` for domain UI + hooks.
- TanStack Query for server data; Zustand only for client ephemeral state.
- No fetch waterfalls without need; prefer parallel loaders.
- Accessibility: labels, focus states, keyboard ops for cart/checkout.

### 1.5 Git / PR

- Branch: `cursor/<descriptive-name>-…` (or team convention).
- Small PRs per phase slice.
- Conventional commits: `feat:`, `fix:`, `docs:`, `chore:`, `test:`, `refactor:`.
- No secrets in commits.

---

## 2. TSDoc / documentation standards

### 2.1 When TSDoc is required

- All **exported** functions, classes, and public React hooks in `packages/shared` and `apps/api`.
- All Nest controllers (brief module purpose) and non-obvious services.
- Complex pure functions (pricing, QR hashing, feature resolution).

### 2.2 Style

```ts
/**
 * Validates a public QR token and returns a bound order session context.
 *
 * @param rawToken - Opaque token from the QR URL path
 * @returns Session claims for cookie issuance
 * @throws {QrValidationError} When token is missing, revoked, rotated, or expired
 */
```

- Use `@param`, `@returns`, `@throws` for public APIs.
- Document security assumptions inline when relevant (`@remarks SECURITY:`).
- Keep comments why/why-not, not what the next line does.
- OpenAPI/Swagger descriptions must match TSDoc intent for public HTTP endpoints.

### 2.3 Markdown docs

- Architecture changes update `docs/ARCHITECTURE.md` / `DATABASE.md` / `SECURITY.md` in the same PR when behavior changes.
- ADR entries appended when decisions flip.

---

## 3. Linting & formatting

| Tool | Scope |
|------|--------|
| ESLint flat config | shared preset: TypeScript, import order, Nest + React plugins as applicable |
| Prettier | shared; run via `pnpm format` |
| EditorConfig | UTF-8, LF, final newline |
| Husky + lint-staged (optional Phase 1) | pre-commit lint/format on staged files |
| `pnpm typecheck` | `tsc --noEmit` per package |
| Prisma | `prisma validate` + format in CI |

CI gate: **lint + typecheck + unit tests** must pass before merge.

---

## 4. Testing strategy

### 4.1 Pyramid

| Layer | Tools | Focus |
|-------|-------|-------|
| Unit | Vitest / Jest | Pure logic: pricing, QR hash, feature resolution, status transitions |
| Integration | Vitest + testcontainers/Postgres or Supabase local | Prisma queries, Nest modules with auth guards |
| E2E | Playwright | QR → menu → cart → order; admin login → accept order |
| Contract | OpenAPI lint / schema tests | Shared Zod ↔ route DTOs |

### 4.2 Mandatory security tests

- Cross-tenant isolation (see `SECURITY.md` §2.4).
- QR revoked/rotated/expired rejected.
- Role matrix smoke tests for critical routes.
- Realtime token mint rejects wrong restaurant membership.

### 4.3 Coverage targets (guidance, not vanity)

- Critical domain (`orders`, `qr`, `auth`, tenant guard): high coverage.
- UI chrome: prefer E2E over brittle unit snapshots.

### 4.4 Test data

- Factories/fixtures per tenant (`restaurantA`, `restaurantB`).
- Never use production data.
- Seed script for local demo only.

---

## 5. Scalability, performance, and security risks

### 5.1 Scalability / performance

| Risk | Mitigation |
|------|------------|
| Hot restaurant order spikes | Indexes on `(restaurant_id, status, placed_at)`; connection pooling; optional queue later |
| Large menus | Pagination/category fetch; CDN cache public menu GETs with short TTL + purge on publish |
| N+1 Prisma queries | `include`/`select` discipline; query reviews |
| Realtime fan-out cost | Thin events + refetch; per-restaurant channels |
| R2 bandwidth | Image size limits, WebP variants (later), CDN caching |
| Monolith growth | Keep modules bounded; extract workers only when needed |

### 5.2 Security risks

| Risk | Mitigation |
|------|------------|
| Cross-tenant IDOR | Tenant Prisma extension + tests + RLS for Realtime paths |
| QR leakage / photocopy | Rotation tooling; monitoring anomalous use_count |
| JWT XSS theft | httpOnly cookies; tight CSP |
| Credential stuffing | Rate limits; lockout/backoff; optional MFA later |
| Presigned URL abuse | Short TTL; content-type + size; prefix checks |
| Dependency CVEs | Automated updates + CI audit |
| Insider super-admin misuse | Audit logs; least privilege roles |

### 5.3 Operational risks

| Risk | Mitigation |
|------|------------|
| Prisma + PgBouncer transaction mode issues | Separate `DATABASE_URL` (pooler) vs `DIRECT_URL` (migrations) |
| Migration downtime | Expand/contract migrations; avoid heavy locks |
| Env drift | Zod-validated config at boot |
| Existing Nuxt site confusion | Clear monorepo README; do not delete Nuxt until A4 decided |

---

## 6. Phased implementation roadmap

Phases are **technical slices**, not calendar estimates. Each phase ends with reviewable artifacts and tests.

### Phase 0 — Alignment

- [x] Inspect existing repository (read-only).
- [x] Publish `ARCHITECTURE.md`, `DATABASE.md`, `SECURITY.md`, `IMPLEMENTATION_PLAN.md`.
- [x] Stakeholder review of ADRs and open questions (approved to start Phase 1).
- [x] Repo strategy: monorepo in this repository; Nuxt marketing preserved under `legacy/`.

**Exit criteria:** Written approval (or explicit decision log) on ADRs.

---

### Phase 1 — Foundation scaffold

**Deliverables**

- [x] Monorepo skeleton: `apps/web`, `apps/api`, `packages/shared`, `packages/prisma`.
- [x] Tooling: ESLint, Prettier, TS strict, CI workflow, Swagger bootstrap.
- [x] Prisma schema v1 matching approved `DATABASE.md` (modifiers deferred).
- [x] Nest health module + config validation.
- [x] Next.js App Router with `[locale]` and empty route group shells.
- [x] next-intl wired (`ar`/`en`, RTL/LTR).
- [x] Env examples for API/web (no secrets).
- [x] Docker Compose Postgres + local migrate path.
- [x] Vitest unit tests for shared/api/web foundation pieces.

**Exit criteria:** `pnpm typecheck && pnpm lint` green; empty apps boot locally; migrations apply to empty Supabase/Postgres.

**Non-goals:** Business features, Realtime, R2 uploads.

---

### Phase 2 — Authentication and core security

**Deliverables**

- [x] Auth module: login, refresh rotation, logout, Argon2id.
- [x] `auth_sessions` Prisma model + migration (hashed refresh, family revoke).
- [x] Short-lived JWT access cookie + httpOnly refresh cookie.
- [x] CSRF double-submit, rate limiting, Helmet headers, Zod validation, exception filter.
- [x] JWT + Roles guards; `/auth/me`.
- [x] Frontend login page + middleware-protected admin/platform shells.
- [x] Negative automated auth tests + Postman collection.
- [x] SECURITY.md authentication section updated.

**Exit criteria:** Auth e2e green; protected routes redirect when logged out; tokens never in localStorage.

---

### Phase 3 — Multi-tenant RBAC

**Deliverables**

- [x] Restaurant + membership authorization services/guards.
- [x] Super Admin restaurant create/list/update/soft-delete + member APIs.
- [x] Restaurant admin APIs scoped by verified membership (OWNER/MANAGER/STAFF).
- [x] Never trust body `restaurantId` for authorization.
- [x] PostgreSQL RLS migration + Prisma interaction documented in SECURITY.md.
- [x] Cross-tenant negative e2e tests (A cannot access B).
- [ ] Menu/catalog features (explicitly out of scope for Phase 3).

**Exit criteria:** Tenancy e2e green; IDOR/cross-tenant attempts return 403.

---

### Phase 4 — Restaurant admin dashboard

**Deliverables**

- [x] Authenticated admin shell (layout, nav, protected pages).
- [x] Restaurant profile APIs + UI (AR/EN names, timezone, currency).
- [x] Branding colors + logo/cover upload (presign → upload → confirm).
- [x] Arabic/English locale settings.
- [x] Dashboard overview stats via tenant-scoped APIs.
- [x] Permission-aware UI (owner/manager edit, staff read-only).
- [x] Loading / error / empty reusable states.

**Exit criteria:** Dashboard e2e green; media attach works locally; staff cannot mutate branding.

---

### Phase 5 — Dynamic menu management

**Deliverables**

- [x] Normalized `categories` / `products` models + RLS migration.
- [x] Category CRUD, ordering, activate/deactivate.
- [x] Product CRUD with AR/EN names & descriptions, AED pricing (fils), availability.
- [x] Product image upload (local + Cloudflare R2 presign when configured).
- [x] Tenant ownership checks on every menu mutation/read.
- [x] Admin menu UI via TanStack Query (no hardcoded catalog).
- [x] Postman examples + automated menu e2e tests.

**Exit criteria:** Menu e2e green; cross-tenant product access denied; AED priceMinor correct.

---

### Phase 6 — Tables & QR management

**Deliverables**

- [x] Dining table create / edit / deactivate (tenant-scoped).
- [x] Cryptographically secure QR mint (HMAC hash at rest; raw returned once).
- [x] QR validate / revoke / regenerate APIs.
- [x] QR PNG generation + download from mint/regenerate.
- [x] Public `/q/{token}` resolves restaurant + table (never trusts client ids).
- [x] Automated tests: valid, invalid, tampered, revoked, rotated, expired.
- [x] Postman examples + RLS on `dining_tables` / `qr_tokens`.

**Exit criteria:** QR e2e green; cross-tenant table ops denied; secrets never persisted.

---

### Phase 7 — Public customer menu & shopping cart

**Deliverables**

- [x] Public menu read API by restaurant slug (active categories + available products only).
- [x] QR validate → client session (Zustand) for table UX; never trust client table ids.
- [x] Public menu UI: branding, sticky categories, smooth scroll, active tracking.
- [x] Product details sheet + Zustand cart (productId + qty only; prices from catalog).
- [x] Arabic RTL / English LTR, mobile-first.
- [x] Automated public-menu e2e + cart pricing unit tests + Postman examples.
- [x] Order session cookie + final order submission (Phase 8).

**Exit criteria:** Public menu renders for active restaurant; cart totals derived from server prices; checkout delivered in Phase 8.

---

### Phase 7.5 — AI-powered menu importer

**Deliverables**

- [x] Multi-image + multi-page PDF uploads with preserved originals (`MENU_IMPORT_SOURCE`).
- [x] Async DB-backed jobs (parse → extract → crop → dedupe); upload HTTP returns immediately.
- [x] Provider abstraction (`stub` / `openai`) with backend-only credentials.
- [x] Draft categories/products with per-field confidence; never invent missing prices/names.
- [x] Product-photo crop candidates (reject decorative/collage/ambiguous) stored via R2/local (`MENU_IMPORT_CROP`).
- [x] Admin review/edit/approve/publish into existing menu APIs; publish defaults unavailable.
- [x] Retry without duplicating fingerprint-stable drafts; tenant isolation + daily quotas.
- [x] Unit/e2e tests + `docs/MENU_IMPORT.md`.

**Exit criteria:** Owner can upload menu media, review draft extraction, and publish approved items into the live catalog without auto-publish.

---

### Phase 6 — Ordering & restaurant operations

**Deliverables**

- [x] Cart (Zustand) + checkout → create order + items + idempotency (delivered as user Phase 8).
- [x] Order status state machine + admin transitions.
- [x] Offers (discount + combo, schedules, activation) — user Phase 9.
- [x] Admin orders board UI.
- [x] Customer order status page (polling + live status sync).

**Exit criteria:** E2E QR → order → staff accept; totals correct; isolation tests for orders.

---

### Phase 7 — Realtime & hardening

**Deliverables**

- [x] Secure backend-managed Socket.IO rooms (`restaurant:{id}:orders`) — chosen over Supabase Realtime until claim auth is guaranteed.
- [x] Admin live updates + notification beep + polling reconnect/fallback.
- [x] Cross-tenant subscribe denial tests.
- Rate limiting, security headers, CSP baseline (partially present).
- Playwright E2E suite in CI (smoke) — deferred.
- Performance pass: indexes verified, menu caching strategy — deferred.

**Exit criteria:** Staff receive events only for their restaurant; load smoke on order create; security checklist signed off.

---

### User Phase 8 — Customer ordering & realtime (this delivery)

See `docs/ORDERING.md`. Maps to plan Phase 6 + realtime slice of Phase 7.

---

### Phase 8 — Billing polish, observability, production readiness

**Deliverables**

- [x] Subscription plans + feature overrides (user Phase 9); payment gateway still out of scope.
- [x] Request IDs + structured 5xx logs (`docs/PRODUCTION.md`); Sentry/OTel still optional.
- [x] Backup/restore + env separation + deploy docs drafted.
- [ ] Privacy policy hooks; PII minimization legal review.
- [ ] MFA / CAPTCHA / payment gateway (if approved).

**Exit criteria:** Production checklist complete in staging; soak; monitored deploy. **Not claimed until checklist is green.**

---

### User Phase 9 — Offers, Super Admin, production prep

**Deliverables**

- [x] Discount + combo offers with original/discounted prices, date/day/time windows, activate/deactivate.
- [x] Super Admin: restaurants, platform admins, plans, per-restaurant feature access.
- [x] Integration/e2e: offers + platform + tenant isolation + realtime authz (existing orders suite).
- [x] Index/performance review notes, logging, backup/deploy docs, security checklist updates.
- [x] Known limitations + production cost sketch in `docs/PRODUCTION.md`.

**Exit criteria:** Local critical suites green; staging soak + human security sign-off still required before production claims.

---

## 7. Phase dependency graph

```text
Phase 0 (docs/approval)
    → Phase 1 (scaffold)
        → Phase 2 (auth)
            → Phase 3 (multi-tenant RBAC)
                → Phase 4 (admin dashboard)
                    → Phase 5 (catalog/QR/media)
                        → Phase 6 (orders)
                            → Phase 7 (realtime/hardening)
                                → Phase 8 (production readiness)
```

No feature phase starts without Phase 0 approval and Phase 1 foundation.

---

## 8. Suggested MVP scope (for confirmation)

**In MVP**

- Multi-tenant restaurants
- AR/EN public menu via secure table QR
- Cart + place order
- Admin menu/tables/QR/orders
- Super Admin restaurants + subscriptions (manual)
- Realtime order notifications
- R2 product images

**Out of MVP (unless you prioritize)**

- Customer accounts / loyalty
- Online payments
- Product modifiers / combo builders
- Kitchen printer integrations
- Multi-branch organizations
- Mobile native apps
- Advanced analytics

---

## 9. Immediate next step after your review

1. You confirm or amend ADRs and open questions (listed in `ARCHITECTURE.md` §14–15 and `SECURITY.md` §12).
2. On approval, Phase 1 scaffold begins **without** deleting the existing Nuxt marketing app (unless you choose A4-c explicitly).
3. Subsequent phases land as separate PRs with tests.

---

## Related documents

- [`ARCHITECTURE.md`](./ARCHITECTURE.md)
- [`DATABASE.md`](./DATABASE.md)
- [`SECURITY.md`](./SECURITY.md)
