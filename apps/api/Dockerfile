# Rally Backend Production Dockerfile (HTTP API + BullMQ Worker)
# Build from monorepo root:
#   docker build -f apps/api/Dockerfile -t rally-api:latest .
#
# Run HTTP API (default — Railway / Render / AWS ECS Fargate):
#   docker run -p 3000:3000 --env-file .env rally-api:latest
#
# Run BullMQ Background Worker (override CMD in Railway/Render/ECS task definition):
#   docker run --env-file .env rally-api:latest node dist/worker.js

# ---------------------------------------------------------------------------
# Stage 1: Install workspace dependencies & compile TypeScript artifacts
# ---------------------------------------------------------------------------
FROM node:24-alpine AS builder

WORKDIR /app

# Copy root and workspace manifests first for optimal Docker layer caching
COPY package.json package-lock.json* ./
COPY packages/config/package.json ./packages/config/
COPY packages/shared/package.json ./packages/shared/
COPY packages/db/package.json ./packages/db/
COPY apps/api/package.json ./apps/api/

# Install workspace dependencies (skip lifecycle scripts for mobile/admin)
RUN npm ci --ignore-scripts --workspace=@sportsapp/config --workspace=@sportsapp/shared --workspace=@sportsapp/db --workspace=api --include-workspace-root

# Copy source code for shared packages and API
COPY packages/config ./packages/config
COPY packages/shared ./packages/shared
COPY packages/db ./packages/db
COPY apps/api ./apps/api

# Compile workspace packages in dependency order
RUN npm run build --workspace=@sportsapp/shared \
  && npm run build --workspace=@sportsapp/db \
  && npm run build --workspace=api

# Prune devDependencies for minimal runtime image
RUN npm prune --omit=dev --workspace=@sportsapp/config --workspace=@sportsapp/shared --workspace=@sportsapp/db --workspace=api --include-workspace-root

# ---------------------------------------------------------------------------
# Stage 2: Minimal production runtime (non-root)
# ---------------------------------------------------------------------------
FROM node:24-alpine AS runner

ENV NODE_ENV=production
ENV PORT=3000

WORKDIR /app

# Copy pruned node_modules and workspace manifests
COPY --from=builder --chown=node:node /app/package.json ./package.json
COPY --from=builder --chown=node:node /app/node_modules ./node_modules

# Copy compiled workspace packages & SQL migrations
COPY --from=builder --chown=node:node /app/packages/shared/package.json ./packages/shared/package.json
COPY --from=builder --chown=node:node /app/packages/shared/dist ./packages/shared/dist

COPY --from=builder --chown=node:node /app/packages/db/package.json ./packages/db/package.json
COPY --from=builder --chown=node:node /app/packages/db/dist ./packages/db/dist
COPY --from=builder --chown=node:node /app/packages/db/migrations ./packages/db/migrations

# Copy compiled NestJS API & BullMQ worker (dist/main.js & dist/worker.js)
COPY --from=builder --chown=node:node /app/apps/api/package.json ./apps/api/package.json
COPY --from=builder --chown=node:node /app/apps/api/dist ./apps/api/dist

# Ensure writable data directory if local snapshot mode is enabled
RUN mkdir -p /app/apps/api/.data && chown -R node:node /app/apps/api/.data

USER node
WORKDIR /app/apps/api

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/v1/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

# Default entrypoint: HTTP API. Override with ["node", "dist/worker.js"] for BullMQ worker.
CMD ["node", "dist/main.js"]
