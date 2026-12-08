# syntax=docker/dockerfile:1.12
# Proxy de entrada (Caddy) sem root. Contexto: infra/proxy.
ARG CADDY_IMAGE=caddy:2.11.9-alpine
FROM ${CADDY_IMAGE}
ARG VCS_REF=unknown
LABEL org.opencontainers.image.title="resort3d-proxy" \
      org.opencontainers.image.description="Proxy de entrada do Resort 3D (Caddy)" \
      org.opencontainers.image.revision="${VCS_REF}"
COPY Caddyfile /etc/caddy/Caddyfile
# apk upgrade: correções de segurança do Alpine publicadas depois da imagem base.
# validate provisiona a CA interna (tls internal): roda num diretório temporário para não deixar chave na imagem.
RUN apk upgrade --no-cache \
 && XDG_DATA_HOME=/tmp/validate XDG_CONFIG_HOME=/tmp/validate \
    caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile \
 && rm -rf /tmp/validate /data/caddy /config/caddy \
 && addgroup -S -g 10002 caddy && adduser -S -D -H -u 10002 -G caddy caddy \
 && mkdir -p /data /config && chown -R caddy:caddy /data /config
USER 10002:10002
EXPOSE 8080 8443
HEALTHCHECK --interval=10s --timeout=3s --start-period=5s --retries=3 \
  CMD ["wget", "-q", "-O", "/dev/null", "http://127.0.0.1:8080/proxy/healthz"]
