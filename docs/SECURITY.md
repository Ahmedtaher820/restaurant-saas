# Security Architecture — Multi-Tenant Restaurant SaaS

> **Status:** Phases 3–9 controls implemented (RBAC, RLS policies, offers/platform features, Socket.IO authz).  
> **Principle:** Security-first, defense in depth.  
> **Last updated:** 2026-12-01  
> **Production claim:** Forbidden until `docs/PRODUCTION.md` critical checklist is green in staging.

---

## 1. Threat model (summary)

| Asset | Threat | Impact |
|-------|--------|--------|
| Tenant data (menus, orders) | Cross-tenant read/write | Privacy breach, competitor leakage |
| Admin credentials | Credential stuffing, XSS token theft | Full restaurant takeover |
| QR tokens | Replay, sharing across tables, brute force | Fraudulent / mis-attributed orders |
| Realtime channels | Unauthorized subscribe | Live order leakage |
| R2 objects | Unauthenticated upload/list | Storage abuse, malware hosting |
| Public order APIs | Spam orders, enumeration | DoS, data scrape |

---

## 2. Tenant isolation strategy

### 2.1 Model

**Shared database + shared schema + mandatory `restaurant_id` discriminator.**

Chosen over schema-per-tenant or database-per-tenant for operational simplicity at SaaS scale (ADR-4 in `ARCHITECTURE.md`).

### 2.2 Isolation layers (defense in depth)

```text
┌─────────────────────────────────────────────────────────┐
│ L1  Network / edge: TLS, WAF/rate limits, CORS allowlist │
├─────────────────────────────────────────────────────────┤
│ L2  AuthN: JWT / order-session cookie                   │
├─────────────────────────────────────────────────────────┤
│ L3  AuthZ guards: role + tenant membership              │
├─────────────────────────────────────────────────────────┤
│ L4  Application queries: Prisma always filters tenant   │
├─────────────────────────────────────────────────────────┤
│ L5  Postgres RLS: policies keyed by request JWT claims  │
├─────────────────────────────────────────────────────────┤
│ L6  Realtime RLS / channel auth                         │
└─────────────────────────────────────────────────────────┘
```

**Hard rule:** Never trust `restaurantId` from a request body as authorization. Tenant access is resolved from authenticated membership (or verified super-admin action on an explicit route param / `X-Restaurant-Id` header that is still membership-checked for restaurant users).

### 2.3 Phase 3 decision (S1) — Prisma + PostgreSQL RLS

| Layer | Phase 3 behavior |
|-------|------------------|
| NestJS / Prisma DB role | Connects as `restaurant` with **`BYPASSRLS`** (trusted server). Application guards + explicit `restaurantId` filters are the primary control. |
| Constrained role | Migration creates `restaurant_app` **without** `BYPASSRLS` for future Realtime / least-privilege DB users. |
| RLS | Enabled + **FORCE** on `restaurants`, `restaurant_members`, `audit_logs`. Policies key off session GUCs `app.restaurant_id` and `app.is_platform`. |
| Request authz | `TenantGuard` + `TenantAccessService` verify membership before controllers run. |

How RLS works with Prisma today:

1. Prisma migrations/runtime use `DATABASE_URL` as role `restaurant` (bypass).
2. Tenant isolation for HTTP APIs is enforced in Nest (`TenantAccessService`) by loading `restaurant_members` for `(userId, restaurantId)` and rejecting mismatches with 403.
3. Body fields such as `restaurantId` are **ignored** for authorization; admin routes use the verified `request.tenant.restaurantId`.
4. To exercise RLS (defense-in-depth / Realtime later), connect as `restaurant_app` and run:
   ```sql
   SELECT set_config('app.restaurant_id', '<uuid>', true);
   SELECT set_config('app.is_platform', 'false', true);
   ```
5. Platform operators set `app.is_platform = true` when using the constrained role.

### 2.4 Tenant context propagation (implemented)

1. Access JWT contains `sub`, `role`, and `restaurantId` (active membership, nullable for super-admin).
2. `@RequireTenant()` + `TenantGuard` resolve access from route param → `X-Restaurant-Id` → JWT claim, then **verify membership**.
3. `@CurrentTenant()` exposes the verified context to controllers/services.
4. Super-admin routes under `/platform/restaurants/:restaurantId` require an explicit restaurant id and `SUPER_ADMIN` / `PLATFORM_SUPPORT`.
5. `POST /auth/switch-restaurant` re-issues the access cookie only after membership verification.

### 2.5 Role mapping (Phase 3)

| Phase brief name | Implementation |
|------------------|----------------|
| SUPER_ADMIN | `UserRole.SUPER_ADMIN` |
| RESTAURANT_ADMIN | `UserRole.RESTAURANT_OWNER` + membership `MemberRole.OWNER` |
| RESTAURANT_STAFF | `UserRole.RESTAURANT_STAFF` + membership `MemberRole.STAFF` |
| Optional manager | `UserRole.RESTAURANT_MANAGER` + `MemberRole.MANAGER` (member invites / settings) |

### 2.6 Cross-tenant test requirements

Automated tests (`apps/api/test/tenancy.e2e.test.ts`) prove:

- Owner A cannot read/update restaurant B via header spoofing or platform routes.
- Owner A updates only restaurant A.
- Super admin can manage A and B.
- Switch-restaurant into a foreign tenant is rejected.
- Body `restaurantId` cannot authorize cross-tenant writes.

---

## 3. Authentication architecture

### 3.1 Actors

| Actor | AuthN mechanism |
|-------|-----------------|
| Super Admin / Platform Support | Email + password → JWT |
| Restaurant Owner / Manager / Staff | Email + password → JWT (membership-scoped) |
| Customer (diner) | **No account** at MVP; **Order Session** after QR validation |

### 3.2 Admin / platform tokens (Phase 2 — implemented)

**Decision S2:** NestJS issues tokens (not Supabase Auth).

| Token | Storage | TTL | Contents |
|-------|---------|-----|----------|
| Access JWT | **httpOnly** cookie `access_token` (Path `/`) | 15 minutes (`JWT_ACCESS_TTL_SECONDS`) | `sub`, `role`, `restaurantId?`, `sid`, `email`, `fullName` |
| Refresh token | **httpOnly** cookie `refresh_token` (Path `{AUTH_COOKIE_PATH_PREFIX}/auth`) | 7 days | Opaque random; only **SHA-256 hash** stored in `auth_sessions` |
| CSRF token | Non-httpOnly cookie `csrf_token` + response body | Tied to refresh TTL | Double-submit via `X-CSRF-Token` header |

Password hashing: **Argon2id** (`argon2` package, type `argon2id`).

#### Cookie + BFF notes

- The Next.js app proxies `/backend/*` → Nest `/api/v1/*` so auth cookies are first-party to the web origin.
- `AUTH_COOKIE_PATH_PREFIX` is `/backend` for the BFF and `/api/v1` for direct API/Postman testing.
- **Never** store access/refresh tokens in `localStorage` or frontend bundles.
- CSRF token may be held **in memory only** on the client.

#### Login flow

1. `GET /api/v1/auth/csrf` — sets CSRF cookie, returns `csrfToken`
2. `POST /api/v1/auth/login` with `X-CSRF-Token` + email/password
3. Verify credentials + `is_active`; resolve optional `restaurantId` from membership
4. Create `auth_sessions` row (hashed refresh + `familyId`)
5. Set access/refresh/csrf cookies; audit `LOGIN_SUCCESS`
6. Failed attempts log `LOGIN_FAILURE` **without passwords**; login is rate-limited

#### Refresh rotation

1. `POST /api/v1/auth/refresh` (CSRF required)
2. Lookup session by refresh hash
3. If session already revoked → **reuse detected** → revoke entire `familyId`, clear cookies, 401
4. Otherwise create replacement session, revoke previous, set new cookies

#### Logout

`POST /api/v1/auth/logout` revokes the current refresh session (if present) and clears cookies.

#### Endpoints

| Method | Path | Auth |
|--------|------|------|
| GET | `/auth/csrf` | Public |
| POST | `/auth/login` | Public + CSRF + throttle |
| POST | `/auth/refresh` | Public + CSRF + refresh cookie |
| POST | `/auth/logout` | Public + CSRF |
| GET | `/auth/me` | Access JWT cookie |

#### Frontend protection

- Middleware blocks `/admin/*` and `/super-admin/*` without a verifiable access JWT cookie.
- Login UI: `/{locale}/login`
- Postman collection: `docs/postman/Restaurant_SaaS_Auth.postman_collection.json`

### 3.3 Customer order session

After successful QR validation:

1. Server creates signed session (JWT or iron-session style) containing:
   - `restaurantId`, `tableId`, `qrTokenId`, `sessionId`, `exp`
2. Set as **httpOnly** cookie `order_session` scoped to path/site.
3. TTL proposal: **2–4 hours** or until end of dining window; refreshable on activity (optional).
4. Session cannot change `tableId` without new QR validation.

### 3.4 Transport security

- HTTPS only in deployed environments.
- HSTS at edge.
- Cookies: `Secure`, `HttpOnly`, `SameSite` tuned for cross-site QR entry (same site preferred via shared parent domain).

---

## 4. Authorization architecture

### 4.1 RBAC matrix (MVP)

| Capability | SUPER_ADMIN | OWNER | MANAGER | STAFF | Public session |
|------------|:-----------:|:-----:|:-------:|:-----:|:--------------:|
| Manage all restaurants | ✓ | | | | |
| Manage plans / features | ✓ | | | | |
| Manage restaurant settings | | ✓ | ✓ | | |
| Manage members | | ✓ | ✓* | | |
| CRUD menu / products | | ✓ | ✓ | read | read menu |
| Manage tables / QR | | ✓ | ✓ | | |
| Manage offers | | ✓ | ✓ | | |
| View orders | | ✓ | ✓ | ✓ | own order |
| Transition order status | | ✓ | ✓ | ✓ | |
| Place order | | | | | ✓ |
| Upload media | | ✓ | ✓ | | |

\*Managers invite staff only (not owners) — configurable.

### 4.2 NestJS enforcement

```text
Request
  → JwtAuthGuard (or OrderSessionGuard for public writes)
  → RolesGuard
  → TenantGuard          # membership + restaurant active + subscription not suspended
  → FeatureFlagGuard     # optional per-route
  → Controller
  → Service (Prisma with tenant scope)
```

Decorators:

- `@Public()` — skip JWT (e.g. health, QR validate, public menu GET)
- Menu import mutations require OWNER/MANAGER; AI provider keys stay on the API (`OPENAI_API_KEY`); import tables are RLS-scoped by `restaurant_id` (see `docs/MENU_IMPORT.md`)
- `@Roles(...)`
- `@RequireFeatures('QR_ORDERING')`

### 4.3 Object-level authorization

- Never trust IDs alone: `updateProduct(id)` must verify `product.restaurantId === ctx.restaurantId`.
- Prefer update queries with composite where: `{ id, restaurantId }`; treat `count === 0` as 404 (do not leak cross-tenant existence differently if avoidable — consistent 404).

---

## 5. Order realtime security (Phase 8)

### 5.1 Goals

- Restaurant staff receive near-real-time order events.
- No cross-tenant channel access.
- No service-role key in the browser.
- Minimal data in push payloads.

### 5.2 Implemented pattern (Nest Socket.IO)

Secure Supabase Realtime claim authorization could not be guaranteed for this delivery, so the API uses a **backend-managed WebSocket**:

1. Nest emits thin events after order create/status updates (`order.created` / `order.updated`).
2. Admin browser connects to namespace `/orders` via same-origin `/socket.io` proxy (httpOnly access cookie).
3. Client sends `orders.subscribe` with `restaurantId`.
4. Gateway verifies access JWT session + `restaurant_members` (or platform role).
5. Cross-tenant attempts are rejected with `{ ok: false, error: 'FORBIDDEN' }` and logged.
6. Payload is intentionally thin; clients refetch order details over HTTP.
7. UI falls back to polling when the socket disconnects.

See `docs/ORDERING.md`.

### 5.3 Future Supabase option (not active)

If claim-scoped Realtime auth is later proven:

1. Nest writes order change + outbox in one transaction.
2. Mint a short-lived Supabase JWT with `restaurant_id` claim.
3. Subscribe only to `restaurant:{restaurantId}:orders` with matching RLS.

### 5.4 Subscription authorization checklist

| Check | Enforced by |
|-------|-------------|
| User is authenticated staff | Access JWT on WS handshake |
| User membership matches restaurant | `orders.subscribe` membership lookup |
| Channel is restaurant-scoped | Server joins `restaurant:{id}:orders` only after authz |
| No service-role key in browser | Never shipped; Nest owns fan-out |
| Reconnect / fallback | Socket.IO reconnect + HTTP polling |

### 5.5 What not to do

- Do not subscribe with anon key to unfiltered `orders` table.
- Do not put PII in Realtime broadcasts.
- Do not reuse one global channel for all restaurants.
- Do not trust frontend totals or status updates.

---

## 6. QR token validation design

### 6.1 Goals

- Bind a physical table to a restaurant securely.
- Prevent trivial guessing of table URLs.
- Support rotation/revocation when stickers are compromised or tables change.
- Trace which token created which order.

### 6.2 Token format (proposal)

Opaque URL token (not a JWT in the QR, to keep QR small and rotatable):

```text
https://{app-host}/{locale}/q/{token}
```

`token` = high-entropy random string (e.g. 32 bytes, base64url).

Server stores only `token_hash = HMAC-SHA256(QR_PEPPER, token)` or `SHA-256(token)` with pepper (**Assumption S4:** HMAC with server pepper).

QR record fields: see `qr_tokens` in `DATABASE.md`.

### 6.3 Validation flow (Phase 6 implemented)

```text
Client POST /api/v1/public/qr/validate { token }
  → HMAC-SHA256(QR_PEPPER, token)
  → lookup qr_tokens by token_hash
  → reject if missing / REVOKED / ROTATED / EXPIRED / table inactive / restaurant inactive
  → verify table.restaurantId === token.restaurantId
  → update last_used_at, use_count
  → return { restaurantId, restaurantSlug, tableId, tableCode, qrTokenId, defaultLocale, currency }
```

Order-session cookie issuance is deferred to the next ordering phase; Phase 6 binds context from the opaque token only.

### 6.3.1 Phase 6 implementation notes

- Mint entropy: 32-byte `base64url` opaque token (not DB ids).
- At-rest: `token_hash` only; raw token + PNG data URL returned once on create/regenerate.
- Deactivating a table revokes its ACTIVE QR tokens.
- Public validate is CSRF-exempt + rate-limited; admin table routes use membership `TenantGuard`.

### 6.4 Security properties

| Control | Detail |
|---------|--------|
| Entropy | ≥ 128 bits random |
| Storage | Hash only |
| Rotation | New token → old status `ROTATED`; stickers reprint |
| Revocation | Immediate `REVOKED` |
| Binding | Token implies `restaurantId` + `tableId`; client cannot override |
| Rate limit | Per IP + per token hash on validate |
| Replay | Allowed for same table (expected); mitigated by session TTL and staff visibility |
| Cross-table misuse | Physically sharing QR misattributes table — operational issue; rotation + staff training |

### 6.5 Anti-abuse

- Rate-limit order creation per session / table / IP.
- Idempotency keys on place-order.
- CAPTCHA later if abuse appears (**Assumption S5:** not MVP).

---

## 7. API & application security controls

| Control | Implementation |
|---------|----------------|
| Input validation | Zod at boundary |
| Output encoding | React default escaping; avoid `dangerouslySetInnerHTML` |
| CORS | Explicit origins for admin/public web |
| Rate limiting | Nest throttler / edge (login, QR validate, place order) |
| Security headers | CSP, X-Content-Type-Options, Referrer-Policy, Frame-Ancestors |
| Secrets | Env / secret manager; never commit |
| Dependency scanning | CI (npm/pnpm audit, Dependabot/Renovate) |
| File uploads | MIME allowlist, size cap, virus scan later; private bucket + public read via CDN for approved assets |
| Logging | Redact tokens, passwords, Authorization headers |
| Audit log | QR rotate, member invite, role change, subscription change |

---

## 8. Media (R2) security

1. Presigned PUT with short expiry (e.g. 5–10 minutes).
2. Object key prefix: `restaurants/{restaurantId}/...`
3. Confirm endpoint verifies key prefix matches tenant.
4. Block HTML/SVG execution risk: serve with correct `Content-Type` + `Content-Disposition` where needed; prefer raster images for products.
5. No public listing of bucket.

### 8.1 Phase 4 implementation notes

- Default `MEDIA_STORAGE=local` writes under `MEDIA_LOCAL_DIR` with HMAC-signed upload tokens (CSRF-exempt PUT, token-bound mime/size/tenant).
- `POST /admin/media/presign` + `POST /admin/media/confirm` require authenticated OWNER/MANAGER membership via `TenantGuard`.
- Object keys are unique; confirm rejects cross-tenant key reuse.
- `media_assets` has FORCE RLS policies keyed by `app.restaurant_id` / `app.is_platform` (Prisma bypass role unchanged).
- Production should set `MEDIA_STORAGE=r2` and wire Cloudflare R2 credentials; API contract stays identical.
- Phase 5 enables Cloudflare R2 presigned PUTs via `@aws-sdk/client-s3` when `MEDIA_STORAGE=r2`.
- Product images require `purpose=PRODUCT` media owned by the same restaurant before attach.

---

## 9. Privacy & data retention (initial)

- Minimize customer PII (optional name/phone).
- Document retention for orders (e.g. 24 months) — legal review TBD.
- Super-admin access logged.
- Right-to-erasure for customer phone on request (manual process MVP).

**Assumption S6:** GDPR/PDPL applicability depends on deployment region; privacy policy required before production.

---

## 10. Secure development practices

- TypeScript `strict` everywhere.
- No `any` without justification + eslint exception.
- PR reviews for authz-sensitive modules (`auth`, `qr`, `orders`, `tenants`).
- Security checklist in PR template for endpoints touching tenancy.
- Separate prod/stage projects (Supabase, R2).

---

## 11. Incident response (lightweight MVP plan)

1. Revoke refresh sessions / rotate JWT secret if auth compromise.
2. Revoke/rotate QR tokens for affected restaurant.
3. Suspend restaurant subscription flag if abuse.
4. Rotate R2 credentials if leaked.
5. Preserve audit_logs and order_status_events for forensics.

---

## 12. Open security decisions for review

1. **S1** Nest DB role: RLS-enforced vs Prisma extension + bypass role.
2. **S2** Nest JWT vs Supabase Auth.
3. Cookie domain strategy for QR deep links.
4. Refresh token storage table vs Redis.
5. Whether customer phone is required (increases PII surface).
6. Outbox vs direct Realtime on `orders` (S3/D7) — **resolved for MVP:** Nest Socket.IO rooms with membership checks.

---

## 13. Phase 9 security review checklist

| Control | Evidence |
|---------|----------|
| Offer mutations tenant-scoped | `@RequireTenant` + Prisma `restaurantId` filters; offers e2e cross-tenant 404 |
| Offer discount not client-trusted | `OffersService.resolveOrderDiscount` + order totals recomputed server-side |
| Feature access server-enforced | `FeatureFlagGuard` + plan/override resolution |
| Platform admin create restricted | `SUPER_ADMIN` only on `/platform/users` |
| Restaurant deactivate blocks members | `TenantAccessService` `RESTAURANT_INACTIVE` |
| Realtime cross-tenant denied | Orders gateway + e2e |
| No service-role keys in web | Socket.IO cookie/auth token only |
| Request correlation | `X-Request-Id` middleware |

Human sign-off (staging): owner / security reviewer must still approve before production.

---

## Related documents

- [`ARCHITECTURE.md`](./ARCHITECTURE.md)
- [`DATABASE.md`](./DATABASE.md)
- [`IMPLEMENTATION_PLAN.md`](./IMPLEMENTATION_PLAN.md)
- [`PRODUCTION.md`](./PRODUCTION.md)
- [`ORDERING.md`](./ORDERING.md)
