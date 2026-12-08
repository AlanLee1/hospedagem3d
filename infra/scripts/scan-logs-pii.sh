#!/bin/sh
# Varre logs (arquivo em $1) por dados pessoais (estrategia.md 6.5c): e-mail, CPF e telefone BR. 0 ocorrência = ok.
set -eu
file="${1:?arquivo de log}"
email='[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}'
cpf='[0-9]{3}\.[0-9]{3}\.[0-9]{3}-[0-9]{2}'
phone='(\+55[ -]?)?\(?[1-9][0-9]\)?[ -]9[0-9]{4}-?[0-9]{4}|\+55[0-9]{2}9[0-9]{8}'
hits=$(grep -Eo "$email|$cpf|$phone" "$file" | grep -Ev '@(example\.(com|org)|resort3d\.local)$' || true)
if [ -n "$hits" ]; then
  echo "scan-logs-pii: possíveis dados pessoais nos logs:" >&2
  echo "$hits" | sort | uniq -c | head -20 >&2
  exit 1
fi
echo "scan-logs-pii: 0 ocorrência em $file"
