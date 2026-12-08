# Atalhos do ambiente local (docker compose). Sem make: sh infra/scripts/dev.sh <alvo>
.PHONY: up down reset seed logs ps config e2e restart-test env
up: ; sh infra/scripts/dev.sh up
down: ; sh infra/scripts/dev.sh down
reset: ; sh infra/scripts/dev.sh reset
seed: ; sh infra/scripts/dev.sh seed
logs: ; sh infra/scripts/dev.sh logs
ps: ; sh infra/scripts/dev.sh ps
config: ; sh infra/scripts/dev.sh config
e2e: ; sh infra/scripts/dev.sh e2e
restart-test: ; sh infra/scripts/dev.sh restart-test
env: ; sh infra/scripts/init-env.sh
