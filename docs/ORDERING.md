# Phase 8 — Customer Ordering & Real-Time Order Management

## Overview

Customers place carts as orders after QR validation. Restaurant staff manage orders on a live board. Pricing, availability, and status transitions are enforced on the API — never trusted from the browser.

## Customer flow

1. Scan table QR → `POST /public/qr/validate` sets an httpOnly `order_session` cookie (signed restaurant/table/QR binding).
2. Browse public menu and build a local cart (product ids + quantities only).
3. `POST /public/orders` with CSRF + `idempotencyKey`:
   - Re-validates QR/table from the signed session
   - Loads live product availability and **server prices**
   - Creates `orders` + `order_items` in one transaction with name/price snapshots
   - Stores idempotency response for safe retries
4. Customer opens `/orders/{trackingToken}` and polls status until a terminal state.
5. While status is still `PENDING`, the customer may `POST /public/orders/track/:token/cancel`, then scan the table QR again and place a corrected order.
6. After `ACCEPTED` (or later), customers cannot edit or cancel via the app — staff handle changes on the admin board.

## Admin flow

1. `GET /admin/orders` lists tenant orders (membership-scoped).
2. `PATCH /admin/orders/:id/status` applies the server state machine:

```text
PENDING → ACCEPTED | REJECTED | CANCELLED
ACCEPTED → PREPARING | CANCELLED
PREPARING → READY | CANCELLED
READY → COMPLETED | CANCELLED
REJECTED / COMPLETED / CANCELLED → (terminal)
```

3. Live board connects to Nest Socket.IO namespace `/orders` and joins `restaurant:{id}:orders` after membership checks.
4. New `order.created` events play a short notification beep; UI also polls as reconnect/fallback.

## Realtime security decision

Supabase Realtime is **not** used for order channels in this phase because claim-scoped channel authorization could not be guaranteed without exposing privileged keys or relying on browser-side filters.

Instead:

- Nest `@WebSocketGateway` namespace `/orders`
- Auth via httpOnly access cookie (same-origin `/socket.io` proxy) or handshake `auth.token`
- Subscribe handler verifies `restaurant_members` (or platform role)
- Cross-tenant subscribe attempts return `{ ok: false, error: 'FORBIDDEN' }`
- No service-role keys are ever shipped to the browser

## Security rules

| Rule | Enforcement |
|------|-------------|
| Do not trust client totals | Server recomputes from `products.price_minor` |
| Do not trust client status | Only admin transitions via state machine |
| Do not trust client table ids | Bound from signed `order_session` + live QR row |
| Tenant isolation | `TenantGuard` + Prisma filters + WS membership check |
| Idempotency | Unique `(restaurant_id, key)` + request hash |
| CSRF | Global guard on place-order and status updates |

## Key endpoints

| Method | Path | Auth |
|--------|------|------|
| POST | `/public/orders` | `order_session` + CSRF |
| GET | `/public/orders/track/:trackingToken` | Public opaque token |
| POST | `/public/orders/track/:trackingToken/cancel` | Public opaque token + CSRF (PENDING only) |
| GET | `/admin/orders` | Staff membership |
| PATCH | `/admin/orders/:id/status` | Staff membership + CSRF |
| WS | `/orders` → `orders.subscribe` | Access JWT + membership |

## Ops notes

- `ORDER_SESSION_TTL_SECONDS` — dining session lifetime
- `ORDERS_REALTIME_ENABLED` — disable gateway if needed
- Web: `NEXT_PUBLIC_WS_URL` optional absolute Socket.IO origin; default same-origin proxy
