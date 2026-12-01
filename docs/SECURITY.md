# Security Architecture — Multi-Tenant Restaurant SaaS

> **Status:** Architecture proposal — awaiting review before Phase 1.  
> **Principle:** Security-first, defense in depth.  
> **Last updated:** 2026-03-01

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

**Hard rule:** A bug at L3/L4 must still fail closed at L5 for any path that touches the database with a constrained role. NestJS primary DB role should still use a user that respects RLS **or** a dedicated app role with forced `restaurant_id` checks in a Prisma extension (Assumption **S1** — pick one implementation in Phase 1).

**Recommendation (S1):**

1. NestJS uses a DB role that **bypasses RLS** only for trusted server paths, **and**
2. Enforce tenant filtering via a **Prisma Client extension** that injects `restaurantId` on all tenant models, **and**
3. Enable RLS for Supabase Realtime / any browser-facing Supabase client using a restricted anon/authenticated key.

Document which DB role Nest uses in runbooks; never expose service role to browsers.

### 2.3 Tenant context propagation

1. Admin JWT contains `sub` (userId), `role`, and `restaurantId` (active tenant).
2. `TenantContextMiddleware` / guard loads membership; rejects mismatch.
3. `@TenantId()` decorator supplies id to services.
4. Super-admin routes omit automatic tenant; require explicit `restaurantId` param when acting on a tenant.
5. Public QR/order session cookie contains `restaurantId` + `tableId` + `qrTokenId` (signed); all public writes bind to that context — client-supplied restaurant id is ignored.

### 2.4 Cross-tenant test requirements

Automated tests must include:

- Staff A cannot `GET/PATCH` staff B’s product by id.
- Order session for restaurant A cannot create order under restaurant B.
- Realtime subscribe to `restaurant:B:orders` fails for user of A.

---

## 3. Authentication architecture

### 3.1 Actors

| Actor | AuthN mechanism |
|-------|-----------------|
| Super Admin / Platform Support | Email + password → JWT |
| Restaurant Owner / Manager / Staff | Email + password → JWT (membership-scoped) |
| Customer (diner) | **No account** at MVP; **Order Session** after QR validation |

### 3.2 Admin / platform tokens

**Assumption S2:** NestJS issues tokens (not Supabase Auth) for clearer multi-role control.

| Token | Storage | TTL (proposal) | Contents |
|-------|---------|----------------|----------|
| Access JWT | Memory / short-lived; optional non-httpOnly only if unavoidable — prefer **httpOnly cookie** | 15 minutes | `sub`, `role`, `restaurantId?`, `sid` |
| Refresh token | httpOnly, Secure, SameSite=Lax/Strict cookie | 7–30 days | Opaque id → server-side session row (or hashed refresh store) |

Password hashing: **Argon2id**.

Login flow:

1. `POST /api/v1/auth/login`
2. Verify credentials + `is_active` + membership if restaurant role
3. Issue access + refresh
4. Audit `LOGIN_SUCCESS` / `LOGIN_FAILURE` (rate-limited)

Logout: revoke refresh session server-side.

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
- `@Roles(...)`
- `@RequireFeatures('QR_ORDERING')`

### 4.3 Object-level authorization

- Never trust IDs alone: `updateProduct(id)` must verify `product.restaurantId === ctx.restaurantId`.
- Prefer update queries with composite where: `{ id, restaurantId }`; treat `count === 0` as 404 (do not leak cross-tenant existence differently if avoidable — consistent 404).

---

## 5. Supabase Realtime security

### 5.1 Goals

- Restaurant staff receive near-real-time order events.
- No cross-tenant channel access.
- No service-role key in the browser.
- Minimal data in push payloads.

### 5.2 Recommended pattern

1. NestJS writes order change + **outbox** row in one transaction (`DATABASE.md` §8).
2. Admin client requests `POST /api/v1/admin/realtime/token` after login.
3. Nest mints a **short-lived** Supabase JWT (or Realtime auth token) embedding claim `restaurant_id`.
4. Client subscribes to channel `restaurant:{restaurantId}:orders` (or postgres_changes filtered by RLS).
5. Payload: `{ eventType, orderId, status, publicCode, tableCode }` — **no** customer phone if avoidable; client refetches details via API.

### 5.3 RLS sketch (conceptual)

```sql
-- Example: outbox readable only when claim matches
CREATE POLICY realtime_outbox_select ON realtime_outbox
  FOR SELECT
  USING (restaurant_id::text = auth.jwt() ->> 'restaurant_id');
```

**Assumption S3:** Realtime uses Supabase JWT signed with the project JWT secret; NestJS is allowed to mint tokens with `role = authenticated` and custom claims. Confirm with Supabase project settings during Phase 1.

### 5.4 Subscription authorization checklist

| Check | Enforced by |
|-------|-------------|
| User is authenticated staff | Nest token mint endpoint |
| User membership matches `restaurant_id` claim | Nest |
| Restaurant subscription allows realtime feature | Nest FeatureFlagGuard |
| Channel name matches claim | Client convention + server-issued channel name only |
| RLS on underlying table | Postgres |
| Token TTL short (e.g. 1 hour) + refresh | Nest |

### 5.5 What not to do

- Do not subscribe with anon key to unfiltered `orders` table.
- Do not put PII in Realtime broadcasts.
- Do not reuse one global channel for all restaurants.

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

### 6.3 Validation flow

```text
Client POST /api/v1/public/qr/validate { token }
  → hash token
  → lookup qr_tokens by token_hash
  → reject if missing / REVOKED / ROTATED / EXPIRED / table inactive / restaurant inactive
  → optional: reject if subscription suspended
  → update last_used_at, use_count
  → issue order_session cookie
  → return { restaurantSlug, tableCode, localeDefaults }
```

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
6. Outbox vs direct Realtime on `orders` (S3/D7).

---

## Related documents

- [`ARCHITECTURE.md`](./ARCHITECTURE.md)
- [`DATABASE.md`](./DATABASE.md)
- [`IMPLEMENTATION_PLAN.md`](./IMPLEMENTATION_PLAN.md)
