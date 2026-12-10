# Restaurant SaaS (QR Ordering)

Multi-tenant restaurant ordering platform with:

- **Public customer web** — QR entry, branded menu, cart, place-order, status tracking
- **Restaurant Admin** — dashboard, menu, AI import, tables/QR, offers, live orders
- **Super Admin** — restaurants, platform admins, plans & feature access

Phases 1–9 are implemented in this monorepo. See `docs/PRODUCTION.md` before treating any environment as production-ready.

Architecture docs:

- [`docs/BACKEND_GUIDE.md`](docs/BACKEND_GUIDE.md) — **دليل الـ Backend بالعربية للمبتدئين** (كل الـ endpoints، الداتابيز، Auth، Socket.IO، env، النشر)
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)
- [`docs/DATABASE.md`](docs/DATABASE.md)
- [`docs/SECURITY.md`](docs/SECURITY.md)
- [`docs/IMPLEMENTATION_PLAN.md`](docs/IMPLEMENTATION_PLAN.md)
- [`docs/ORDERING.md`](docs/ORDERING.md)
- [`docs/PRODUCTION.md`](docs/PRODUCTION.md)
- [`docs/DEPLOY.md`](docs/DEPLOY.md)

## Stack

| Layer | Tech |
|-------|------|
| Web | Next.js App Router, React, TypeScript strict, TanStack Query, Zustand, next-intl |
| API | NestJS, TypeScript strict, Swagger, Socket.IO |
| Data | PostgreSQL (Docker Compose or Supabase), Prisma |
| Monorepo | pnpm workspaces + Turborepo |

## Repository layout

```text
frontend/         Next.js (UI + BFF)
backend/          NestJS API
packages/shared   Shared Zod schemas / enums
packages/prisma   Prisma schema + generated client
packages/tsconfig Shared TS configs
packages/eslint-config Shared ESLint flat configs
docs/             Architecture & ops documents
```

Ship to GitHub + Vercel + Railway: [`docs/SHIP.md`](docs/SHIP.md)

## Prerequisites

- Node.js **22+**
- pnpm **10+**
- Docker (recommended) **or** a local PostgreSQL 16 instance

## Quick start

### 1. Install dependencies

```bash
pnpm install
```

### 2. Configure environment

```bash
cp .env.example .env
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

Default local DB URL:

```text
postgresql://restaurant:restaurant@localhost:5432/restaurant_saas?schema=public
```

### 3. Start PostgreSQL

```bash
docker compose up -d
```

### 4. Generate Prisma client + migrate + seed

```bash
pnpm db:generate
pnpm db:migrate:deploy
pnpm --filter @restaurant-saas/prisma seed
```

Default local accounts:

| Role | Email | Password |
| --- | --- | --- |
| Super admin (seeded) | `admin@example.com` | `ChangeMeNow!123` |
| Restaurant owner (demo cafe) | `owner@demo-cafe.test` | `OwnerPass123!` |

Seed creates the super admin plus feature definitions and `STARTER` / `GROWTH` / `ENTERPRISE` plans. Create a restaurant (and its owner) from Super Admin → Restaurants, or use the demo owner above when that account already exists in your local DB.

### 5. Run apps

```bash
pnpm dev
```

- Web: http://localhost:3000/ar  
- Login: http://localhost:3000/ar/login  
- Super Admin: http://localhost:3000/ar/super-admin/restaurants  
- API health: http://localhost:3001/api/v1/health  
- Swagger: http://localhost:3001/api/docs  

For direct API/Postman cookie paths, set `AUTH_COOKIE_PATH_PREFIX=/api/v1` in `backend/.env`.  
The web BFF uses `AUTH_COOKIE_PATH_PREFIX=/backend` (default).

## Quality commands

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

## Local cafe demo

Step-by-step Arabic/English runbook for cloning, seeding, LAN demo, and customer cancel rules: [`docs/DEMO_LOCAL.md`](docs/DEMO_LOCAL.md).

## Notes

- Arabic (`ar`, RTL) is the default locale; English (`en`, LTR) is also wired.
- Access/refresh tokens are httpOnly cookies only — never `localStorage`.
- Order realtime uses a Nest Socket.IO gateway (not browser service-role keys).
- Production readiness checklist, known limitations, and cost sketch: `docs/PRODUCTION.md`.
- The previous Mashawirk Nuxt marketing site lives under `legacy/mashawirk-marketing` and is not part of the Turborepo pipeline.
