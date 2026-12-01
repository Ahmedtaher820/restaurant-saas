# Production Readiness — Phase 9

> **Status:** Prepared for staging soak. **Not claimed production-ready** until the acceptance checklist below is green in a non-local environment.  
> **Last updated:** 2026-12-01 (Africa/Cairo)

---

## 1. Acceptance checklist (critical)

| Area | Test / control | Status in this branch |
|------|----------------|------------------------|
| Auth cookies httpOnly + CSRF | API auth e2e | Pass (local CI suite) |
| Tenant isolation (HTTP) | tenancy + menu + orders + offers e2e | Pass (local) |
| Realtime authorization | orders e2e cross-tenant subscribe denial | Pass (local) |
| Offer pricing server-side | offers module + place-order offerId path | Pass (unit + e2e create) |
| Feature flags | FeatureFlagGuard + platform overrides e2e | Pass (local) |
| Restaurant activate/deactivate | platform e2e | Pass (local) |
| Secrets never in browser | No service-role / OpenAI keys in web | Pass (code review) |
| Staging deploy smoke | Web + API + Postgres + WS proxy | **Pending operator run** |
| Backup restore drill | Documented procedure exercised | **Pending** |
| External monitoring alerts | Sentry/OTel wired in staging | **Partial** (request IDs only) |
| Penetration / security review sign-off | Checklist in SECURITY.md §Phase 9 | **Pending human review** |

**Do not market the system as production-ready until every row is Pass in staging.**

---

## 2. Environment separation

| Env | Web | API | DB | Notes |
|-----|-----|-----|----|-------|
| local | `:3000` | `:3001` | Docker Compose Postgres | Seeded super-admin |
| staging | staging host | staging API | Managed Postgres | Separate JWT secrets, `COOKIE_SECURE=true` |
| production | prod host | prod API | Managed Postgres + PITR | No seed passwords; rotate QR_PEPPER / JWT |

Rules:

- Distinct `DATABASE_URL`, `JWT_ACCESS_SECRET`, `QR_PEPPER`, media credentials per env.
- `NODE_ENV=production` enables secure cookies.
- Never reuse local seed credentials outside local.
- Web `NEXT_PUBLIC_*` must never include secrets.

---

## 3. Error logging & monitoring

Implemented now:

- `X-Request-Id` middleware on all API routes.
- Error envelope includes `requestId`.
- 5xx logs emit structured JSON (`msg`, `requestId`, `path`, `code`).

Recommended next (ops):

1. Ship API stdout to your log drain (Datadog / CloudWatch / Loki).
2. Add Sentry (or OpenTelemetry) with `requestId` as a tag — **not wired in this PR**.
3. Alert on 5xx rate, login failures, and WS subscribe FORBIDDEN spikes.

---

## 4. Backup & recovery

### PostgreSQL

1. Enable automated daily backups + point-in-time recovery on the managed provider.
2. Retention: ≥ 7 days staging, ≥ 30 days production.
3. Quarterly restore drill:
   - Provision a scratch database from latest backup.
   - Run `pnpm db:migrate:deploy`.
   - Smoke: login, list restaurants, place a test order.
4. Document RPO/RTO with the hosting provider (target RPO ≤ 24h, RTO ≤ 4h for MVP).

### Object storage (R2/local media)

- Enable versioning on the media bucket.
- Keep lifecycle rules for incomplete multipart uploads.

### Secrets

- Store in the host secret manager; rotate JWT/QR pepper with dual-publish window.

---

## 5. Performance & indexing review

Hot paths covered by indexes (see `docs/DATABASE.md`):

- `orders (restaurant_id, status, placed_at DESC)`
- `orders (restaurant_id, public_code)` unique
- `offers (restaurant_id, is_active, starts_at)`
- `offer_products (product_id)`
- `qr_tokens (restaurant_id, table_id, status)`
- `products (restaurant_id, category_id, sort_order)`

Load notes for MVP:

- Admin order board polls as fallback (20s when live, 4s when disconnected).
- Public menu is read-mostly; consider CDN/cache later.
- Avoid N+1: offer/order list endpoints use Prisma `include`.

---

## 6. Deployment overview

See `docs/DEPLOY.md` for the SaaS monorepo deploy path (web + API + DB + Socket.IO proxy).

Minimum production topology:

```text
Internet → TLS terminator → Next.js (web) → /backend + /socket.io → Nest API
                                         ↘ Postgres
                                         ↘ R2 (media)
```

---

## 7. Known limitations

1. No Playwright browser E2E in CI yet (API Vitest e2e covers core flows).
2. Observability is request-id + Nest logs only — no Sentry/OTel exporter shipped.
3. Supabase Realtime not used; Nest Socket.IO is single-node (needs Redis adapter for multi-instance).
4. Billing payments / invoice gateway not integrated — plans are entitlement metadata only.
5. Offers do not yet support stacking multiple offers on one cart.
6. Feature limits (`maxTables` / `maxProducts` in plan `limits` JSON) are stored but not fully enforced on every write path.
7. `docs/DEPLOY_DOMAIN.md` remains legacy Nuxt marketing deploy — use `docs/DEPLOY.md` for this SaaS.
8. Platform UI create-restaurant form is API-backed; super-admin restaurant creation UX is list/manage focused (create via API/Postman still supported).

---

## 8. Production cost sketch (monthly, indicative AED)

| Item | Low (MVP) | Growth |
|------|-----------|--------|
| Managed Postgres | 150–400 | 800–2,000 |
| App hosting (web+api, 2 small) | 200–500 | 800–1,500 |
| Object storage + egress | 50–150 | 300–800 |
| Observability | 0–200 | 300–800 |
| Domains / TLS / email | 50–100 | 100–250 |
| **Total rough** | **~450–1,350** | **~2,300–5,350** |

OpenAI menu import and optional SMS are usage-based extras. Costs vary by region and provider; treat as planning estimates only.
