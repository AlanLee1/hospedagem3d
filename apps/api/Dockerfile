# syntax=docker/dockerfile:1.12
# API do Resort 3D (NestJS 12, ESM). Contexto de build: raiz do monorepo.
#   docker build -f apps/api/Dockerfile -t resort3d-api .
# Estágios: manifests → deps (dev) → build → prod-deps → runtime (não root, sem npm).
ARG NODE_IMAGE=node:22.23.5-alpine3.24

FROM ${NODE_IMAGE} AS manifests
WORKDIR /src
COPY . .
RUN sh infra/scripts/collect-manifests.sh /out

FROM ${NODE_IMAGE} AS deps
WORKDIR /repo
COPY --from=manifests /out/ ./
# .npmrc libera só os install scripts de @swc/core e esbuild (npm 11 bloqueia o resto).
RUN --mount=type=cache,target=/root/.npm \
    npm ci --workspace @resort3d/api --no-audit --no-fund

FROM deps AS build
COPY apps/api/ apps/api/
RUN npm run build --workspace @resort3d/api

FROM ${NODE_IMAGE} AS prod-deps
WORKDIR /repo
COPY --from=manifests /out/ ./
RUN --mount=type=cache,target=/root/.npm \
    npm ci --workspace @resort3d/api --omit=dev --no-audit --no-fund \
 && mkdir -p apps/api/node_modules

FROM ${NODE_IMAGE} AS runtime
ARG VCS_REF=unknown
LABEL org.opencontainers.image.title="resort3d-api" \
      org.opencontainers.image.description="API do Resort 3D (NestJS)" \
      org.opencontainers.image.revision="${VCS_REF}" \
      org.opencontainers.image.licenses="UNLICENSED"
# npm/yarn não são usados em runtime: removidos para reduzir superfície e CVEs.
# apk upgrade: correções de segurança do Alpine publicadas depois da imagem base.
RUN apk upgrade --no-cache \
 && rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack \
           /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /opt/yarn-* \
           /usr/local/bin/yarn /usr/local/bin/yarnpkg
ENV NODE_ENV=production \
    PORT=3000
WORKDIR /app
COPY --from=prod-deps /repo/node_modules ./node_modules
COPY --from=prod-deps /repo/apps/api/node_modules ./apps/api/node_modules
COPY --from=build /repo/apps/api/dist ./apps/api/dist
COPY apps/api/package.json ./apps/api/package.json
WORKDIR /app/apps/api
USER 1000:1000
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=3s --start-period=10s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/health/live').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node", "dist/main.js"]
