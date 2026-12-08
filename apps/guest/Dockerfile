# syntax=docker/dockerfile:1.12
# App do hóspede (Vite, build estático) servido por nginx sem root. Contexto: raiz do monorepo.
#   docker build -f apps/guest/Dockerfile -t resort3d-guest .
# Por padrão gera o build "API real" (mesma origem, atrás do proxy). Para o build demo com MSW:
#   --build-arg VITE_API_BASE_URL= --build-arg VITE_API_MOCK=true
ARG NODE_IMAGE=node:22.23.5-alpine3.24
ARG NGINX_IMAGE=nginxinc/nginx-unprivileged:1.31.7-alpine3.24

FROM ${NODE_IMAGE} AS manifests
WORKDIR /src
COPY . .
RUN sh infra/scripts/collect-manifests.sh /out

FROM ${NODE_IMAGE} AS deps
WORKDIR /repo
COPY --from=manifests /out/ ./
RUN --mount=type=cache,target=/root/.npm \
    npm ci --workspace @resort3d/guest --no-audit --no-fund

FROM deps AS build
ARG GUEST_BASE_PATH=/
ARG VITE_API_BASE_URL=/
ARG VITE_API_MOCK=false
ARG VITE_ASSET_BASE_URL=
ARG VITE_DEFAULT_SLUG=resort-demo
ENV GUEST_BASE_PATH=${GUEST_BASE_PATH} \
    VITE_API_BASE_URL=${VITE_API_BASE_URL} \
    VITE_API_MOCK=${VITE_API_MOCK} \
    VITE_ASSET_BASE_URL=${VITE_ASSET_BASE_URL} \
    VITE_DEFAULT_SLUG=${VITE_DEFAULT_SLUG}
COPY packages/ packages/
COPY contracts/ contracts/
COPY docs/design/i18n-s1.md docs/design/i18n-s1.md
COPY apps/guest/ apps/guest/
RUN npm run build --workspace @resort3d/guest

FROM ${NGINX_IMAGE} AS runtime
ARG VCS_REF=unknown
LABEL org.opencontainers.image.title="resort3d-guest" \
      org.opencontainers.image.description="App do hóspede do Resort 3D (estático)" \
      org.opencontainers.image.revision="${VCS_REF}" \
      org.opencontainers.image.licenses="UNLICENSED"
# Correções de segurança do Alpine publicadas depois da imagem base.
USER root
RUN apk upgrade --no-cache
COPY infra/guest-web/default.conf /etc/nginx/conf.d/default.conf
COPY --from=build /repo/apps/guest/dist /usr/share/nginx/html
# A imagem base já roda como nginx (uid 101) e escuta em 8080.
USER 101:101
EXPOSE 8080
HEALTHCHECK --interval=10s --timeout=3s --start-period=5s --retries=3 \
  CMD ["wget", "-q", "-O", "/dev/null", "http://127.0.0.1:8080/healthz"]
