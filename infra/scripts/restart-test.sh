#!/bin/sh
# Teste de reinício (docs/qa/estrategia.md 6.2). Pré-requisito: stack em pé (dev.sh up).
# Para cada serviço: SIGKILL e depois `restart`; mede o tempo até a API ficar ready e /resort-demo responder.
# Saída: tabela no stdout e JSON em $RESTART_REPORT (padrão restart-report.json). Falha se algum > $RESTART_LIMIT_S.
#
# EXPECT_DB_READINESS=true (a partir de S1, quando /health/ready verificar o banco): exige 503 em /health/ready
# e 200 em /health/live enquanto o db está fora.
set -eu
cd "$(dirname "$0")/../.."
BASE="${BASE_URL:-http://localhost:${PROXY_HTTP_PORT:-8080}}"
LIMIT="${RESTART_LIMIT_S:-60}"
SERVICES="${RESTART_SERVICES:-api guest-web proxy db cache storage}"
REPORT="${RESTART_REPORT:-restart-report.json}"
EXPECT_DB="${EXPECT_DB_READINESS:-false}"
fail=0
results=""

code() { curl -s -o /dev/null -w '%{http_code}' --max-time 3 "$1" || true; }
healthy() { [ "$(code "$BASE/health/ready")" = "200" ] && [ "$(code "$BASE/resort-demo")" = "200" ]; }

wait_healthy() {
  start=$(date +%s)
  while :; do
    now=$(date +%s); elapsed=$((now - start))
    if healthy && [ -z "$(docker compose ps --format '{{.Service}} {{.Health}}' | grep -v ' healthy$' | grep -v '^migrate' || true)" ]; then
      echo "$elapsed"; return 0
    fi
    [ "$elapsed" -ge "$LIMIT" ] && { echo "$elapsed"; return 1; }
    sleep 2
  done
}

healthy || { echo "restart-test: stack não está saudável em $BASE; rode dev.sh up antes" >&2; exit 1; }

for svc in $SERVICES; do
  for mode in kill restart; do
    if [ "$mode" = kill ]; then
      docker compose kill -s SIGKILL "$svc" >/dev/null
      if [ "$svc" = db ] && [ "$EXPECT_DB" = true ]; then
        sleep 2
        ready=$(code "$BASE/health/ready"); live=$(code "$BASE/health/live")
        if [ "$ready" != 503 ] || [ "$live" != 200 ]; then
          echo "FALHA db fora: /health/ready=$ready (esperado 503), /health/live=$live (esperado 200)"; fail=1
        fi
      fi
      # restart: unless-stopped não religa um container morto por `kill` do compose; o start faz o papel do supervisor.
      docker compose start "$svc" >/dev/null
    else
      docker compose restart "$svc" >/dev/null
    fi
    if secs=$(wait_healthy); then status=ok; else status=FALHA; fail=1; fi
    printf '%-10s %-8s %4ss %s\n' "$svc" "$mode" "$secs" "$status"
    results="${results}{\"service\":\"$svc\",\"mode\":\"$mode\",\"seconds\":$secs,\"status\":\"$status\"},"
  done
done

# Fumaça pós-reinício: API do hóspede e app.
smoke_api=$(code "$BASE/v1/resorts/resort-demo"); smoke_app=$(code "$BASE/resort-demo")
echo "fumaça: GET /v1/resorts/resort-demo=$smoke_api, GET /resort-demo=$smoke_app"
[ "$smoke_api" = 200 ] && [ "$smoke_app" = 200 ] || fail=1

printf '{"limitSeconds":%s,"baseUrl":"%s","results":[%s],"smoke":{"api":%s,"app":%s},"passed":%s}\n' \
  "$LIMIT" "$BASE" "${results%,}" "$smoke_api" "$smoke_app" "$([ $fail = 0 ] && echo true || echo false)" > "$REPORT"
echo "relatório: $REPORT"
exit $fail
