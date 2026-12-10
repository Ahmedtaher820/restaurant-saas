# Restaurant SaaS (QR Ordering)

Multi-tenant restaurant ordering platform: customers scan a table QR, browse a bilingual branded menu, place an order, and track status live. Restaurant staff run menu, tables/QR, offers, and a live orders board. Platform operators manage restaurants, plans, and feature access.

Phases 1–9 ship in this monorepo. Read [`docs/PRODUCTION.md`](docs/PRODUCTION.md) before treating any environment as production-ready.

## About this repository

Restaurant SaaS is a portfolio application that shows how **Ahmed Taher** designs and ships full-stack product work: clear layering (Next.js UI + NestJS API + Prisma/PostgreSQL), typed shared contracts, bilingual UX (Arabic RTL default + English), httpOnly cookie auth, and documentation that stays next to the code.

The same engineering approach appears in his other project, **[Nexa Store](https://github.com/Ahmedtaher820/Ecommerce-Nexa-Store-Nuxt)**. Together, the two codebases demonstrate conventions across domains (restaurant SaaS vs e-commerce), not a single one-off demo.

## Screenshots

Captured from the running product (also under the project media store). Files live in [`docs/screenshots/`](docs/screenshots/).

| Landing | Customer menu | Cart |
| --- | --- | --- |
| ![Landing](docs/screenshots/landing-desktop-1440.png) | ![Menu](docs/screenshots/menu-products-desktop-1440.png) | ![Cart](docs/screenshots/ordering-cart-desktop-1440.png) |

| Order tracking | Admin dashboard | Live orders |
| --- | --- | --- |
| ![Tracking](docs/screenshots/order-tracking-desktop-1440.png) | ![Admin](docs/screenshots/admin-dashboard-desktop-1440.png) | ![Orders](docs/screenshots/admin-orders-desktop-1440.png) |

| Menu admin | Tables / QR | Super Admin |
| --- | --- | --- |
| ![Menu admin](docs/screenshots/admin-menu-desktop-1440.png) | ![Tables](docs/screenshots/admin-tables-desktop-1440.png) | ![Super Admin](docs/screenshots/super-admin-restaurants-desktop-1440.png) |

Mobile captures: `menu-products-mobile-390.png`, `menu-qr-mobile-390.png`, `ordering-cart-mobile-390.png`, `order-tracking-mobile-390.png`.

## Stack

| Layer | Tech |
| --- | --- |
| Web | Next.js App Router, React, TypeScript strict, TanStack Query, Zustand, next-intl |
| API | NestJS, TypeScript strict, Swagger, Socket.IO |
| Data | PostgreSQL 16, Prisma ORM |
| Monorepo | pnpm workspaces + Turborepo |
| Auth | httpOnly cookies (JWT access + opaque refresh), CSRF double-submit, Argon2id |

```text
frontend/         Next.js (UI + BFF rewrites to API + Socket.IO)
backend/          NestJS API
packages/shared   Shared Zod schemas / enums
packages/prisma   Prisma schema + migrations + seed
docs/             Architecture, deploy, and beginner guides
```

## Quick start

**Prerequisites:** Node.js **22+**, pnpm **10.33+** (see `packageManager` in root `package.json`), Docker (recommended) **or** PostgreSQL 16.

```bash
git clone https://github.com/Ahmedtaher820/restaurant-saas.git
cd restaurant-saas

pnpm install

cp .env.example .env
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
cp packages/prisma/.env.example packages/prisma/.env

docker compose up -d

pnpm db:generate
pnpm db:migrate:deploy
pnpm --filter @restaurant-saas/prisma seed

pnpm dev
```

Then open:

| Surface | URL |
| --- | --- |
| Web (Arabic RTL) | [http://localhost:3000/ar](http://localhost:3000/ar) |
| Login | [http://localhost:3000/ar/login](http://localhost:3000/ar/login) |
| Super Admin | [http://localhost:3000/ar/super-admin/restaurants](http://localhost:3000/ar/super-admin/restaurants) |
| Restaurant Admin | [http://localhost:3000/ar/admin](http://localhost:3000/ar/admin) |
| API health | [http://localhost:3001/api/v1/health](http://localhost:3001/api/v1/health) |
| Swagger (local) | [http://localhost:3001/api/docs](http://localhost:3001/api/docs) |

Default local DB URL:

```text
postgresql://restaurant:restaurant@localhost:5432/restaurant_saas?schema=public
```

Cookie path tip: web BFF uses `AUTH_COOKIE_PATH_PREFIX=/backend` (default). For Postman hitting the API directly, set `AUTH_COOKIE_PATH_PREFIX=/api/v1` in `backend/.env`.

## Admin / staff dashboard access

These accounts are for **local development and demos only**. Never reuse them on a public deployment. Change passwords immediately after any shared demo.

### Seeded by `pnpm --filter @restaurant-saas/prisma seed`

| Role | Email | Password | How to reach the dashboard |
| --- | --- | --- | --- |
| Super Admin | `admin@example.com` | `ChangeMeNow!123` | Login → [http://localhost:3000/ar/super-admin/restaurants](http://localhost:3000/ar/super-admin/restaurants) |

The seed also creates feature definitions (`QR_ORDERING`, `OFFERS`, `MENU_IMPORT`, `REALTIME_ORDERS`) and plans `STARTER` / `GROWTH` / `ENTERPRISE`. It does **not** create restaurants or restaurant staff by itself.

### Create a restaurant owner (first-time local)

1. Sign in as Super Admin at [http://localhost:3000/ar/login](http://localhost:3000/ar/login).
2. Open Super Admin → Restaurants → create a restaurant + owner (pick any email/password you will remember, e.g. `owner@demo-cafe.test` / `OwnerPass123!`).
3. Sign out, then sign in as that owner.
4. Restaurant Admin home: [http://localhost:3000/ar/admin](http://localhost:3000/ar/admin)  
   Useful pages: `/ar/admin/orders`, `/ar/admin/menu`, `/ar/admin/tables`.
5. Add managers/staff from **Admin → members** (or Super Admin → restaurant members). Staff use the same login URL and land on `/ar/admin` with view-scoped permissions.

| Role (after you create them) | Typical email (example) | Dashboard |
| --- | --- | --- |
| Restaurant Owner | e.g. `owner@demo-cafe.test` | [/ar/admin](http://localhost:3000/ar/admin) |
| Manager / Staff | emails you assign | same admin shell; staff cannot manage menu/tables/media |

Customer flow (no login): scan QR → public menu → cart → place order → tracking page.

## Environment variables

### Frontend (`frontend/.env`) — every `NEXT_PUBLIC_*` plus server helpers

| Variable | Required | Local example | Production (Vercel) |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_API_BASE_URL` | Yes | `/backend` | `/backend` |
| `NEXT_PUBLIC_APP_URL` | Yes | `http://localhost:3000` | `https://YOUR-APP.vercel.app` |
| `NEXT_PUBLIC_WS_URL` | Optional | leave empty (same-origin `/socket.io` proxy) or `http://127.0.0.1:3001` | leave empty so Socket.IO uses the Vercel `/socket.io` rewrite |
| `API_INTERNAL_URL` | Yes (server) | `http://127.0.0.1:3001` | `https://YOUR-API.up.railway.app` (**no** `/api/v1` suffix) |
| `JWT_ACCESS_SECRET` | Recommended | same as backend (≥32 chars) | **identical** to backend |

### Backend (`backend/.env`) — minimum to run

| Variable | Required | Local | Production |
| --- | --- | --- | --- |
| `DATABASE_URL` / `DIRECT_URL` | Yes | Compose URL above | Railway/Render Postgres |
| `JWT_ACCESS_SECRET` | Yes | ≥32 chars | unique random ≥32 |
| `QR_PEPPER` | Yes (real deploys) | ≥32 chars | unique random ≥32 |
| `CORS_ORIGINS` | Yes | `http://localhost:3000` | exact Vercel origin(s) |
| `PUBLIC_APP_URL` | Yes | `http://localhost:3000` | Vercel URL |
| `AUTH_COOKIE_PATH_PREFIX` | Yes behind BFF | `/backend` | `/backend` |
| `COOKIE_SECURE` | Prod | `false` | `true` |
| `ORDERS_REALTIME_ENABLED` | Recommended | `true` | `true` |
| `MEDIA_PUBLIC_BASE_URL` | Yes for images | `http://localhost:3000/backend` | `https://YOUR-APP.vercel.app/backend` |

Full list (media/R2, menu import, seed, throttles): see [`docs/BACKEND_GUIDE.md`](docs/BACKEND_GUIDE.md) §8 and `backend/.env.example`.

## Deploy (Vercel frontend + Railway/Render API)

**Order matters:** API + Postgres first, then Vercel, then fix CORS with the final frontend URL.

### A) Backend on Railway (NestJS + PostgreSQL)

1. Open [railway.app](https://railway.app) → **New Project** → **Deploy from GitHub** → select `restaurant-saas`.
2. Confirm Docker build uses `backend/Dockerfile` (`railway.toml` already points there; build context = repo root).
3. **Add Postgres** plugin / database.
4. Set variables (copy exactly, then replace placeholders):

| Key | Exact value to enter |
| --- | --- |
| `DATABASE_URL` | from Railway Postgres (connection URL) |
| `DIRECT_URL` | usually the same as `DATABASE_URL` |
| `JWT_ACCESS_SECRET` | generate a random string ≥ 32 characters |
| `QR_PEPPER` | another random string ≥ 32 characters |
| `CORS_ORIGINS` | `https://YOUR-FRONTEND.vercel.app` (update after Vercel exists) |
| `PUBLIC_APP_URL` | same as the Vercel URL |
| `AUTH_COOKIE_PATH_PREFIX` | `/backend` |
| `COOKIE_SECURE` | `true` |
| `NODE_ENV` | `production` |
| `MEDIA_PUBLIC_BASE_URL` | `https://YOUR-FRONTEND.vercel.app/backend` |
| `ORDERS_REALTIME_ENABLED` | `true` |

5. After first deploy, open Railway **Shell** (or a one-off run) and execute:

```bash
pnpm db:migrate:deploy
pnpm --filter @restaurant-saas/prisma seed
```

6. Copy the public API origin, e.g. `https://xxx.up.railway.app` (no path). Health: `GET https://xxx.up.railway.app/api/v1/health`.

**Render alternative:** use `render.yaml` (same Dockerfile + Postgres). Set the same secrets in the Render dashboard.

### B) Frontend on Vercel (Next.js) — click-by-click

1. Open [vercel.com](https://vercel.com) → **Add New…** → **Project** → Import `Ahmedtaher820/restaurant-saas`.
2. Click **Edit** next to Root Directory → set **`frontend`** → Continue.
3. Framework Preset: **Next.js** (auto). `frontend/vercel.json` already sets:
   - `installCommand`: `cd .. && pnpm install --frozen-lockfile`
   - `buildCommand`: build `@restaurant-saas/shared` then `@restaurant-saas/frontend`
4. **Environment Variables** (Production + Preview):

| Name | Value |
| --- | --- |
| `API_INTERNAL_URL` | `https://xxx.up.railway.app` (Railway origin only — **do not** append `/api/v1`) |
| `NEXT_PUBLIC_API_BASE_URL` | `/backend` |
| `NEXT_PUBLIC_APP_URL` | `https://YOUR-APP.vercel.app` (or your custom domain) |
| `NEXT_PUBLIC_WS_URL` | leave **unset** (recommended) so the browser uses same-origin `/socket.io` |
| `JWT_ACCESS_SECRET` | **exactly the same** string as Railway `JWT_ACCESS_SECRET` |

5. Deploy. Copy the Vercel URL.
6. Go back to Railway and set `CORS_ORIGINS`, `PUBLIC_APP_URL`, and `MEDIA_PUBLIC_BASE_URL` to that final Vercel URL (with `/backend` only on the media base). Redeploy API if needed.
7. Smoke test: `https://YOUR-APP.vercel.app/ar/login` → Super Admin → create restaurant → tables → QR → place order → watch `/ar/admin/orders`.

### Why not Nest on Vercel?

NestJS + Socket.IO + long-lived sessions need a persistent Node process. Railway/Render fit; Vercel serverless does not.

### Your ordered checklist (accounts you create)

The agent cannot create your Vercel/Railway accounts. Do this in order:

1. Push / ensure `main` is on GitHub (`Ahmedtaher820/restaurant-saas`).
2. Create Railway project + Postgres; paste the env table above; deploy API.
3. Run migrate + seed in Railway shell.
4. Create Vercel project; Root Directory = `frontend`; paste the Vercel env table; deploy.
5. Patch Railway `CORS_ORIGINS` / `PUBLIC_APP_URL` / `MEDIA_PUBLIC_BASE_URL` with the real Vercel URL.
6. Login with seed Super Admin; change password; create your first restaurant owner.
7. Optional: point a custom domain on Vercel and update `NEXT_PUBLIC_APP_URL` + Railway CORS again.

## Backend guide (Arabic)

Full beginner-friendly walkthrough of every backend piece (architecture, **all API endpoints**, database, auth, Socket.IO, validation, env vars, deploy, troubleshooting, glossary):

→ **[`docs/BACKEND_GUIDE.md`](docs/BACKEND_GUIDE.md)**

## Scripts

| Script | Purpose |
| --- | --- |
| `pnpm dev` | Frontend + backend (Turbo parallel) |
| `pnpm build` | Production build all packages |
| `pnpm lint` / `pnpm typecheck` / `pnpm test` | Quality gates |
| `pnpm db:generate` | Generate Prisma client |
| `pnpm db:migrate:deploy` | Apply migrations |
| `pnpm --filter @restaurant-saas/prisma seed` | Seed super admin + plans |

## More docs

| Doc | Contents |
| --- | --- |
| [`docs/BACKEND_GUIDE.md`](docs/BACKEND_GUIDE.md) | Arabic backend guide for non-specialists |
| [`docs/SHIP.md`](docs/SHIP.md) | Short Arabic ship path (Vercel + Railway) |
| [`docs/DEPLOY.md`](docs/DEPLOY.md) | Deploy / proxy / rollback notes |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | System architecture |
| [`docs/DATABASE.md`](docs/DATABASE.md) | Data model |
| [`docs/SECURITY.md`](docs/SECURITY.md) | Auth, tenancy, CSRF |
| [`docs/ORDERING.md`](docs/ORDERING.md) | Order flow |
| [`docs/PRODUCTION.md`](docs/PRODUCTION.md) | Production readiness |
| [`docs/DEMO_LOCAL.md`](docs/DEMO_LOCAL.md) | Local cafe demo runbook |

## Notes

- Arabic (`ar`, RTL) is the default locale; English (`en`, LTR) is also wired.
- Access/refresh tokens are httpOnly cookies only — never `localStorage`.
- Order realtime uses a Nest Socket.IO gateway (not browser service-role keys).
- The previous Mashawirk Nuxt marketing site lives under `legacy/mashawirk-marketing` and is not part of the Turborepo pipeline.
