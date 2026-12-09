#!/bin/sh
# Cria o bucket de assets com leitura anônima (GetObject) e um objeto de prova (_probe.txt).
# Idempotente: bucket já existente não é erro. Variáveis: S3_ENDPOINT, S3_REGION, S3_BUCKET, S3_ACCESS_KEY, S3_SECRET_KEY.
set -eu
: "${S3_ACCESS_KEY:?STORAGE_ACCESS_KEY_ID vazio: rode infra/scripts/init-env.sh}"
: "${S3_SECRET_KEY:?STORAGE_SECRET_ACCESS_KEY vazio: rode infra/scripts/init-env.sh}"
url="${S3_ENDPOINT}/${S3_BUCKET}"
s3() { curl -sS --aws-sigv4 "aws:amz:${S3_REGION}:s3" --user "${S3_ACCESS_KEY}:${S3_SECRET_KEY}" "$@"; }

code=$(s3 -o /dev/null -w '%{http_code}' -X PUT "$url")
case "$code" in
  200) echo "storage-init: bucket ${S3_BUCKET} criado" ;;
  409) echo "storage-init: bucket ${S3_BUCKET} já existe" ;;
  *) echo "storage-init: falha ao criar bucket (HTTP $code)" >&2; exit 1 ;;
esac

policy=$(printf '{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Principal":{"AWS":["*"]},"Action":["s3:GetObject"],"Resource":["arn:aws:s3:::%s/*"]}]}' "$S3_BUCKET")
code=$(s3 -o /dev/null -w '%{http_code}' -X PUT -H 'Content-Type: application/json' --data "$policy" "${url}?policy=")
case "$code" in 200|204) echo "storage-init: leitura anônima liberada" ;; *) echo "storage-init: falha na policy (HTTP $code)" >&2; exit 1 ;; esac

code=$(s3 -o /dev/null -w '%{http_code}' -X PUT -H 'Content-Type: text/plain' --data 'ok' "${url}/_probe.txt")
[ "$code" = 200 ] || { echo "storage-init: falha ao gravar _probe.txt (HTTP $code)" >&2; exit 1; }
echo "storage-init: ok"
