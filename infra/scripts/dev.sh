#!/bin/sh
# Atalhos do ambiente local (equivalentes aos alvos do Makefile). Rode no WSL/Linux, na raiz do repo.
#   sh infra/scripts/dev.sh up|down|reset|seed|logs|ps|config|e2e|restart-test
set -eu
cd "$(dirname "$0")/../.."
cmd="${1:-up}"
[ $# -gt 0 ] && shift
dc() { docker compose "$@"; }
case "$cmd" in
  up)      sh infra/scripts/init-env.sh; dc up -d --build --wait --wait-timeout 300 "$@"; dc ps ;;
  down)    dc --profile e2e --profile observability --profile mail down --remove-orphans "$@" ;;
  reset)   dc --profile e2e --profile observability --profile mail down --volumes --remove-orphans
           sh infra/scripts/init-env.sh; dc up -d --build --wait --wait-timeout 300; dc ps ;;
  seed)    # F1: seed em memória na API; recarregar = rodar o job migrate e reiniciar a API.
           dc run --rm migrate; dc restart api; dc up -d --wait --wait-timeout 120 api; dc ps api ;;
  logs)    dc logs -f --tail=200 "$@" ;;
  ps)      dc ps "$@" ;;
  config)  sh infra/scripts/init-env.sh; dc config --quiet && echo "compose.yaml válido" ;;
  e2e)     sh infra/scripts/init-env.sh
           FAKE_ENGINE_SCENARIOS=enabled dc up -d --build --wait --wait-timeout 300
           FAKE_ENGINE_SCENARIOS=enabled dc --profile e2e run --rm e2e "$@" ;;
  restart-test) sh infra/scripts/restart-test.sh "$@" ;;
  *) echo "uso: $0 up|down|reset|seed|logs|ps|config|e2e|restart-test" >&2; exit 2 ;;
esac
