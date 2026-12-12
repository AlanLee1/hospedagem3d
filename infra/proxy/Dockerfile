# syntax=docker/dockerfile:1.12
# Proxy de entrada (Caddy) sem root. Contexto: infra/proxy.
ARG CADDY_VERSION=2.11.9
ARG CADDY_IMAGE=caddy:${CADDY_VERSION}-alpine
ARG CADDY_BUILDER_IMAGE=caddy:${CADDY_VERSION}-builder-alpine

# Estágio de build: Caddy oficial recompilado com klauspost/compress 1.20.2 (CVE-2026-116591; o Caddy 2.11.9
# publicado ainda embute 1.20.1). Remover o --replace quando o Caddy trouxer >= 1.20.2 (Dependabot na imagem base).
FROM ${CADDY_BUILDER_IMAGE} AS builder
RUN xcaddy build "$CADDY_VERSION" \
      --replace github.com/klauspost/compress=github.com/klauspost/compress@v1.20.2 \
      --output /usr/bin/caddy

FROM ${CADDY_IMAGE}
COPY --from=builder /usr/bin/caddy /usr/bin/caddy
ARG VCS_REF=unknown
LABEL org.opencontainers.image.title="resort3d-proxy" \
      org.opencontainers.image.description="Proxy de entrada do Resort 3D (Caddy)" \
      org.opencontainers.image.revision="${VCS_REF}"
COPY Caddyfile /etc/caddy/Caddyfile
# apk upgrade: correções de segurança do Alpine publicadas depois da imagem base.
# validate provisiona a CA interna (tls internal): roda num diretório temporário para não deixar chave na imagem.
# setcap -r: o binário do builder traz cap_net_bind_service=ep, que o exec recusa com cap_drop ALL (portas 8080/8443 não precisam).
# DL3018 (versões não fixadas no apk add) é intencional: o apk upgrade acima já traz as correções mais recentes do Alpine, e pinar versão de pacote quebraria o build quando ela saísse do índice.
# hadolint ignore=DL3018
RUN apk upgrade --no-cache \
 && apk add --no-cache --virtual .cap libcap-setcap \
 && setcap -r /usr/bin/caddy \
 && apk del .cap \
 && XDG_DATA_HOME=/tmp/validate XDG_CONFIG_HOME=/tmp/validate \
    caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile \
 && rm -rf /tmp/validate /data/caddy /config/caddy \
 && addgroup -S -g 10002 caddy && adduser -S -D -H -u 10002 -G caddy caddy \
 && mkdir -p /data /config && chown -R caddy:caddy /data /config
USER 10002:10002
EXPOSE 8080 8443
HEALTHCHECK --interval=10s --timeout=3s --start-period=5s --retries=3 \
  CMD ["wget", "-q", "-O", "/dev/null", "http://127.0.0.1:8080/proxy/healthz"]
