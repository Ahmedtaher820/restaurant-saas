# Build from monorepo root: docker build -f backend/Dockerfile .
FROM node:22-bookworm-slim AS build
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml turbo.json ./
COPY frontend/package.json ./frontend/
COPY backend/package.json ./backend/
COPY packages ./packages
RUN pnpm install --frozen-lockfile
COPY backend ./backend
RUN pnpm --filter @restaurant-saas/shared build \
  && pnpm --filter @restaurant-saas/prisma generate \
  && pnpm --filter @restaurant-saas/backend build

FROM node:22-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV API_HOST=0.0.0.0
ENV API_PORT=3001
RUN corepack enable
COPY --from=build /app /app
EXPOSE 3001
CMD ["pnpm", "--filter", "@restaurant-saas/backend", "start:prod"]
