# Restaurant SaaS (QR Ordering)

Multi-tenant restaurant ordering platform with:

- **Public customer web** (digital menu + QR entry shells)
- **Restaurant Admin** dashboard shell
- **Super Admin** platform shell

Phase 1 delivers **foundation and infrastructure only** (no auth / business features yet).

Architecture docs:

- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)
- [`docs/DATABASE.md`](docs/DATABASE.md)
- [`docs/SECURITY.md`](docs/SECURITY.md)
- [`docs/IMPLEMENTATION_PLAN.md`](docs/IMPLEMENTATION_PLAN.md)

## Stack

| Layer | Tech |
|-------|------|
| Web | Next.js App Router, React, TypeScript strict, TanStack Query, Zustand, next-intl |
| API | NestJS, TypeScript strict, Swagger |
| Data | PostgreSQL (Docker Compose or Supabase), Prisma |
| Monorepo | pnpm workspaces + Turborepo |

## Repository layout

```text
apps/web          Next.js frontend
apps/api          NestJS backend
packages/shared   Shared Zod schemas / enums
packages/prisma   Prisma schema + generated client
packages/tsconfig Shared TS configs
packages/eslint-config Shared ESLint flat configs
legacy/mashawirk-marketing  Preserved Nuxt marketing site (untouched runtime)
docs/             Architecture documents
```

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
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env
```

Default local DB URL:

```text
postgresql://restaurant:restaurant@localhost:5432/restaurant_saas?schema=public
```

### 3. Start PostgreSQL

**Docker Compose (recommended):**

```bash
docker compose up -d
```

**Local Postgres alternative:** create role/database matching `.env.example`.

### 4. Generate Prisma client + migrate

```bash
pnpm db:generate
pnpm db:migrate
```

For the first migration name, use `init` when Prisma prompts.

### 5. Run apps

```bash
# both (API :3001, Web :3000)
pnpm dev

# or separately
pnpm dev:api
pnpm dev:web
```

- Web: http://localhost:3000/ar  
- API health: http://localhost:3001/api/v1/health  
- Swagger: http://localhost:3001/api/docs  

## Quality commands

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

## Notes

- Arabic (`ar`, RTL) is the default locale; English (`en`, LTR) is also wired.
- The previous Mashawirk Nuxt marketing site lives under `legacy/mashawirk-marketing` and is not part of the Turborepo pipeline.
- Authentication, QR validation, ordering, and Realtime arrive in later phases.
