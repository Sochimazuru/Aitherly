# syntax=docker/dockerfile:1
# Aitherly site-host image. Build context: the repository root (monorepo: shared packages and
# modules are workspace TypeScript sources executed with tsx).
#   docker build -f deploy/docker/site-host.Dockerfile .
FROM node:22.20.0-bookworm-slim AS build
ENV CI=true PNPM_HOME=/pnpm PATH=/pnpm:$PATH
RUN corepack enable && corepack prepare pnpm@9.15.4 --activate
WORKDIR /app
COPY . .
# The local .npmrc keeps pnpm stores outside the repo (WSL workstation); use in-image defaults.
RUN sed -i '/^store-dir/d;/^virtual-store-dir/d;/^package-import-method/d' .npmrc \
 && echo "store-dir=/pnpm/store" >> .npmrc \
 && pnpm install --frozen-lockfile --prod --filter "@aitherly/site-host..." \
 && rm -rf /pnpm/store

FROM node:22.20.0-bookworm-slim
ENV NODE_ENV=production AITHERLY_PROCESS=site-host
WORKDIR /app
COPY --from=build --chown=node:node /app /app
USER node
WORKDIR /app/apps/site-host
# Web service: listens on $PORT (Render injects it) on all interfaces; /health checks the database.
EXPOSE 10000
CMD ["./node_modules/.bin/tsx", "src/index.ts"]
