# Deploy — Restaurant SaaS monorepo

> Use this document for the Next.js + NestJS platform.  
> `docs/DEPLOY_DOMAIN.md` is legacy Nuxt marketing-site only.

## Prerequisites

- Node 22+, pnpm 10+
- PostgreSQL 16+
- Object storage (local disk for staging smoke, R2 for production)
- TLS terminator / reverse proxy that supports WebSocket upgrades

## Build

```bash
pnpm install --frozen-lockfile
pnpm db:generate
pnpm build
```

## Migrate + seed (staging only for seed)

```bash
pnpm db:migrate:deploy
# seed only on local/staging bootstrap — never production with default passwords
pnpm --filter @restaurant-saas/prisma seed
```

## Runtime processes

1. **API** — `pnpm --filter @restaurant-saas/backend start:prod` (port 3001)
2. **Web** — `pnpm --filter @restaurant-saas/frontend start` (port 3000)

Environment highlights:

| Variable | Service | Notes |
|----------|---------|-------|
| `DATABASE_URL` | API/Prisma | Prefer pooled URL in serverless; direct for migrate |
| `JWT_ACCESS_SECRET` | API + Web middleware | ≥ 32 chars, unique per env |
| `QR_PEPPER` | API | ≥ 32 chars |
| `CORS_ORIGINS` | API | Exact web origins |
| `AUTH_COOKIE_PATH_PREFIX` | API | `/backend` behind Next rewrite |
| `COOKIE_SECURE` | API | `true` in production |
| `ORDERS_REALTIME_ENABLED` | API | `true` |
| `MEDIA_STORAGE` | API | `r2` in production |
| `NEXT_PUBLIC_API_BASE_URL` | Web | `/backend` |
| `API_INTERNAL_URL` | Web | Internal API base for rewrites |
| `JWT_ACCESS_SECRET` | Web | Same as API for middleware JWT check |

## Reverse proxy

Forward:

- `/` → Next.js
- `/backend/*` → Nest `/api/v1/*` (or rely on Next rewrites)
- `/socket.io` → Nest Socket.IO (WebSocket + polling)

Ensure sticky sessions **or** add a Redis Socket.IO adapter before running multiple API replicas.

## Health

- `GET /api/v1/health`
- Synthetic check: login → list platform restaurants (staging credentials)

## Rollback

1. Redeploy previous web+api images/artifacts.
2. Do **not** automatically down-migrate Prisma in production; forward-fix with a new migration.
3. Restore DB only via PITR if a bad migration corrupted data.
