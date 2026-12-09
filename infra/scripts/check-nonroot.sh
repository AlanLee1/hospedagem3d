#!/bin/sh
# Confere que nenhum processo dos serviços em execução roda como root (prompt 05: menor privilégio).
# Cobre também imagens de terceiros (db, cache, storage), que o job "images" não inspeciona.
set -eu
cd "$(dirname "$0")/../.."
fail=0
for svc in $(docker compose ps --status running --format '{{.Service}}'); do
  for cid in $(docker compose ps -q "$svc"); do
    uids=$(docker top "$cid" -o uid,pid | tail -n +2 | awk '{print $1}' | sort -u | tr '\n' ' ')
    case " $uids " in
      "  ") echo "FALHA $svc: não foi possível listar os processos"; fail=1 ;;
      *" 0 "*) echo "FALHA $svc: processo com uid 0 (uids: $uids)"; fail=1 ;;
      *) echo "ok    $svc: uids dos processos: $uids" ;;
    esac
  done
done
exit $fail
