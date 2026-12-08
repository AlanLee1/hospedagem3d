#!/bin/sh
# Cria .env a partir de .env.example (se não existir) e preenche segredos vazios com valores aleatórios.
# Idempotente: nunca sobrescreve um valor já definido.
set -eu
cd "$(dirname "$0")/../.."
[ -f .env ] || { cp .env.example .env; echo "init-env: .env criado a partir de .env.example"; }
rand() { head -c 24 /dev/urandom | od -An -tx1 | tr -d ' \n'; }
for key in POSTGRES_PASSWORD REDIS_PASSWORD STORAGE_ACCESS_KEY_ID STORAGE_SECRET_ACCESS_KEY; do
  if grep -q "^${key}=$" .env; then
    value="$(rand)"
    sed -i.bak "s/^${key}=$/${key}=${value}/" .env && rm -f .env.bak
    echo "init-env: ${key} gerado"
  elif ! grep -q "^${key}=" .env; then
    echo "${key}=$(rand)" >> .env
    echo "init-env: ${key} acrescentado"
  fi
done
if [ "$(id -u)" != "0" ]; then
  # Runner e2e grava relatórios no checkout montado com o uid/gid de quem roda o compose.
  sed -i.bak "s/^E2E_UID=.*/E2E_UID=$(id -u)/; s/^E2E_GID=.*/E2E_GID=$(id -g)/" .env && rm -f .env.bak
fi
chmod 600 .env 2>/dev/null || true
