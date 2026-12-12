# C8 · Contrato de runtime

- Dono: DevOps · Versão: **1.3.0** (base 1.0.0 congelada no gate da F2) · 2026-12-12
- Consumidores: Backend (`apps/api`), Frontend (`apps/guest`, futuros `apps/admin` e widget), QA.
- Alvos: **dev e CI** = `docker compose` (`compose.yaml`); **produção** = Vercel (front estático + API em Vercel Functions) com **PostgreSQL gerenciado** padrão (provedor a definir, ADR-0006) acessível por `DATABASE_URL` e armazenamento **S3-compatível** (provedor a definir). Fontes: ADR-0004, ADR-0006, `CLAUDE.md`.

## 1. Regras que todo serviço cumpre

| # | Regra | Como se verifica |
|---|---|---|
| R1 | Configuração **só por variáveis de ambiente**; nada de URL, chave ou senha no código ou no Git | `.env.example` lista todas; gitleaks no CI |
| R2 | Mesmos nomes de variável nos dois alvos (dev e produção); só os valores mudam | Tabela da seção 2 |
| R3 | `Dockerfile` multi-stage, versões fixadas, usuário **não root**, sem ferramentas de build no runtime | hadolint + `docker image inspect` (job `images`) |
| R4 | Serviço declarado no `compose.yaml` com `healthcheck` e `restart`; jobs de execução única (`migrate`, `storage-init`, `e2e`) com `restart: "no"` e saída 0 como sinal | `docker compose up --wait` |
| R5 | HTTP: `GET /health/live` (processo responde; nunca verifica dependências) e `GET /health/ready` (200 só se **todas** as dependências obrigatórias respondem; senão 503 com o detalhe por verificação) | Teste de reinício (`infra/scripts/restart-test.sh`) |
| R6 | Logs dos serviços da aplicação (`api`, `migrate`): **uma linha JSON por evento no stdout**, com `time`, `level`, `message`, `traceId` e `tenantId` quando houver; corpo de requisição e dados pessoais nunca são registrados | `infra/scripts/scan-logs-pii.sh` no job `e2e` |
| R7 | `traceId` vem de `traceparent` (W3C), `X-Request-Id` ou é gerado; propagado para chamadas de saída | Testes da API |
| R8 | Métricas e traces via **OpenTelemetry OTLP** (`OTEL_EXPORTER_OTLP_ENDPOINT`); vazio = desligado | Perfil `observability` |
| R9 | Migrações SQL versionadas e **idempotentes**, executadas como job separado (`migrate`), nunca no boot da API | Job `migrate` no compose; passo de release em produção |
| R10 | Sem estado em memória entre requisições **em produção** (cache, sessão, fila por portas com adaptador externo); nada de trabalho longo dentro de uma requisição | Revisão do Backend; regra do ADR-0006 |
| R11 | Sem sistema de arquivos gravável em runtime (containers rodam `read_only`; `/tmp` em tmpfs) | `compose.yaml` |
| R12 | Encerramento limpo em `SIGTERM` em até 10 s | Teste de reinício (`restart`) |

## 2. Variáveis de ambiente

Legenda da coluna **Lida hoje**: ✔ a API já lê; **S1** = reservada, o Backend passa a ler quando o adaptador chegar.

### 2.1 API (`apps/api`)

| Variável | Lida hoje | Padrão | Dev (compose) | Produção (Vercel + PostgreSQL gerenciado) |
|---|---|---|---|---|
| `PORT` | ✔ | `3000` | `3000` | ignorada (Vercel Functions) |
| `NODE_ENV` | ✔ | — | `production` | `production` |
| `LOG_LEVEL` | ✔ | `info` | `.env` | `info` |
| `CORS_ORIGINS` | ✔ | vazio (desligado) | vazio (mesma origem via proxy) | domínio(s) do front e dos sites dos resorts |
| `APP_PUBLIC_URL` | ✔ | vazio (origem da requisição) | vazio (mesma origem via proxy) | origem do app (`https://...`, sem caminho), para o link compartilhável (S4, opcional) |
| `BOOKING_ENGINE_TIMEOUT_MS` | ✔ | `3000` | `.env` | manter abaixo do limite de execução da função |
| `BOOKING_ENGINE_RETRIES` | ✔ | `1` | `.env` | `1` |
| `BOOKING_ENGINE_BACKOFF_MS` | ✔ | `100` | `.env` | `100` |
| `AVAILABILITY_CACHE_TTL_SECONDS` | ✔ | `60` | `.env` | `60` |
| `AVAILABILITY_CACHE_STALE_SECONDS` | ✔ | `1800` | `.env` | `1800` |
| `FAKE_ENGINE_LATENCY_MS` | ✔ | `80` | `.env` (k6 no CI: `300`) | só enquanto não houver motor real |
| `FAKE_ENGINE_SLOW_LATENCY_MS` | ✔ | `5000` | `.env` | idem |
| `FAKE_ENGINE_FAILURE_RATE` | ✔ | `0` | `.env` | `0` |
| `FAKE_ENGINE_SCENARIO` | ✔ | `ok` | `.env` | `ok` |
| `FAKE_ENGINE_SCENARIOS` | ✔ | `disabled` | `disabled`; `enabled` só no perfil e2e/CI | **sempre `disabled`** |
| `DATABASE_URL` | ✔ | — | `postgres://…@db:5432/resort3d` (montada pelo compose) | PostgreSQL gerenciado, via pooler em modo transação; TLS obrigatório (`sslmode=require`) |
| `MIGRATE_DATABASE_URL` | ✔ | `DATABASE_URL` | igual a `DATABASE_URL` | conexão **direta** (sem pooler) para DDL; usada só pelo job de migração |
| `CACHE_URL` | ✔ | — (sem valor = cache em memória, só dev/teste) | `redis://:…@cache:6379/0` | a definir (ADR-0006): Redis HTTP serverless ou cache em tabela do Postgres |
| `STORAGE_ENDPOINT` | ✔ | — | `http://storage:9000` | endpoint S3 do provedor a definir |
| `STORAGE_REGION` | ✔ | `us-east-1` | `us-east-1` | do provedor |
| `STORAGE_BUCKET` | ✔ | `resort3d-assets` | `resort3d-assets` | do provedor |
| `STORAGE_ACCESS_KEY_ID` / `STORAGE_SECRET_ACCESS_KEY` | ✔ | — | gerados pelo `init-env.sh` | segredos da Vercel |
| `STORAGE_FORCE_PATH_STYLE` | ✔ | `true` | `true` | conforme o provedor |
| `STORAGE_PUBLIC_BASE_URL` | ✔ | — | `http://localhost:8080/media` | CDN/URL pública dos assets |
| `STORAGE_UPLOAD_ENDPOINT` | ✔ | = `STORAGE_ENDPOINT` | vazio (a API assina para `STORAGE_ENDPOINT`; o S5-OPS publica um endpoint do navegador com CORS e preenche esta variável) | origem S3 que o **navegador** alcança, usada nas URLs pré-assinadas de upload (C4) |
| `ADMIN_AUTH_DEV` | ✔ | `disabled` | `disabled`; `enabled` só em dev/testes: liga o emissor local de tokens e `POST /admin/v1/dev/token` | **sempre `disabled`** (com `enabled` e `ADMIN_OIDC_ISSUER` juntos a API não sobe) |
| `ADMIN_OIDC_ISSUER` | ✔ | vazio (sem ele e sem `ADMIN_AUTH_DEV`, `/admin/v1` recusa tudo com 401) | vazio | URL do emissor OIDC do painel (provedor a definir); a API valida o JWT por JWKS |
| `ADMIN_OIDC_AUDIENCE` | ✔ | vazio (obrigatória com o emissor) | vazio | audiência (`aud`) esperada nos tokens |
| `ADMIN_OIDC_JWKS_URL` | ✔ | vazio (descoberta por `<emissor>/.well-known/openid-configuration`) | vazio | URL do JWKS, se o emissor não publicar a descoberta |
| `SECRETS_ENCRYPTION_KEY` | ✔ | vazio (sem ela, credenciais de integração não são aceitas: 503) | vazio ou 32 bytes em base64 | 32 bytes aleatórios em base64 (`openssl rand -base64 32`); segredo da Vercel |
| `OTEL_SERVICE_NAME` | S1 | `resort3d-api` | `resort3d-api` | `resort3d-api` |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | S1 | vazio | vazio ou `http://observability:4318` | coletor OTLP a definir |

### 2.2 App do hóspede (`apps/guest`, variáveis de **build**)

| Variável | Padrão | Dev (compose, imagem `guest-web`) | CI · GitHub Pages (demo) | Produção (Vercel) |
|---|---|---|---|---|
| `GUEST_BASE_PATH` | `/` | `/` | `/<repo>/` (calculado de `github.event.repository.name`) | `/` |
| `VITE_API_BASE_URL` | vazio (liga o mock MSW) | `/` (mesma origem, via proxy) | vazio (MSW) | URL do projeto da API na Vercel |
| `VITE_API_MOCK` | `true` sem API | `false` | padrão | `false` |
| `VITE_ASSET_BASE_URL` | base do app | vazio | vazio | `STORAGE_PUBLIC_BASE_URL` quando os modelos saírem do bundle |
| `VITE_DEFAULT_SLUG` | `resort-demo` | `resort-demo` | `resort-demo` | slug do tenant padrão |

### 2.3 Só do ambiente de dev/CI

`COMPOSE_PROJECT_NAME`, `IMAGE_NAMESPACE`, `IMAGE_TAG`, `PROXY_BIND`, `PROXY_HTTP_PORT`, `PROXY_HTTPS_PORT`, `MEDIA_CORS_ORIGIN`, `POSTGRES_USER`, `POSTGRES_DB`, `POSTGRES_PASSWORD`, `REDIS_PASSWORD`, `STORAGE_IMAGE`, `GRAFANA_PORT`, `MAILPIT_UI_PORT`, `E2E_UID`, `E2E_GID`, `E2E_BASE_URL` (runner Playwright: `http://proxy:8080`). Ver `.env.example`.

## 3. Dev e CI (`docker compose`)

| Serviço | Imagem | Porta interna | Health | Depende de |
|---|---|---|---|---|
| `proxy` | `resort3d-proxy` (Caddy 2.11.9, uid 10002) | 8080 / 8443 → host `127.0.0.1:8080/8443` | `GET /proxy/healthz` | `api`, `guest-web` saudáveis; `storage-init` concluído |
| `guest-web` | `resort3d-guest` (nginx-unprivileged 1.31.7, uid 101) | 8080 | `GET /healthz` | — |
| `api` | `resort3d-api` (Node 22.23.5 alpine, uid 1000) | 3000 | `GET /health/ready` (banco migrado e cache) | `db` e `cache` saudáveis; `migrate` concluído |
| `migrate` | mesma da `api` | — | saída 0 (`node dist/migrate.js`: migrações + seed) | `db` saudável |
| `db` | `postgres:17.12-alpine3.24` | 5432 | `pg_isready` | — |
| `cache` | `redis:7.4.12-alpine3.22` (uid 999) | 6379 | `redis-cli ping` | — |
| `storage` | `rustfs/rustfs:1.0.7` (S3, uid 10001) | 9000 | `GET /health` | — |
| `storage-init` | mesma do `storage` | — | saída 0 (cria o bucket `STORAGE_BUCKET` com leitura anônima e `_probe.txt`; idempotente) | `storage` saudável |
| `observability` (perfil) | `grafana/otel-lgtm:0.42.0` | 3000 → host 3001; OTLP 4317/4318 | `GET /api/health` | — |
| `mailpit` (perfil `mail`) | `axllent/mailpit:v1.34.1` | 8025 → host 8025 | `mailpit readyz` | — |
| `e2e` (perfil) | `mcr.microsoft.com/playwright:v1.65.2-noble` | — | job | `proxy` saudável |
| `admin-web` | **pendente** (sem `apps/admin`; entra em S5) | — | — | — |

Segredos: `config` e `build` funcionam sem `.env` (interpolação com padrão vazio); `db`, `cache`, `storage` e `storage-init` recusam subir com segredo vazio. Nenhum processo roda como root (`infra/scripts/check-nonroot.sh`, também no CI).

Roteamento do proxy: `/v1/*`, `/health/*` e `/assets/<slug>/plans/<andar>.svg` → `api`; `/media/*` → bucket público do `storage`; `<slug>.localhost/` → redireciona para `/<slug>`; o resto → `guest-web`. Redes: `edge` (proxy, runners) e `backend` (`internal: true`, sem saída para a internet). Logs dos containers: `json-file` com rotação (10 MB × 3).

**Banco e cache (S1):** `migrate` aplica migrações e seed antes de a `api` subir; `/health/ready` verifica `database` e `cache` (db fora ⇒ `ready` 503 e `live` 200, exigido pelo teste de reinício com `EXPECT_DB_READINESS=true`). A API ainda não usa o `storage`. A demo estática (Pages) não tem API: as plantas SVG são geradas no build com `npm run plans:export -w apps/api -- apps/guest/public`.

**Storage local:** o ADR-0006 previa MinIO no dev, mas o MinIO deixou de publicar imagens públicas (Docker Hub e quay.io recusam o pull). O `storage` usa RustFS (Apache-2.0, API S3); qualquer S3 compatível entra trocando `STORAGE_IMAGE` e as credenciais.

## 4. Produção (Vercel + PostgreSQL gerenciado) · preparado, sem conta

- **Front:** `vercel.json` na raiz (build `npm run build -w @resort3d/guest`, saída `apps/guest/dist`, fallback SPA, cache imutável dos arquivos com hash). Variáveis da seção 2.2 no projeto da Vercel.
- **API:** projeto Vercel separado com entrypoint serverless fino. Rascunho e o que o Backend precisa fazer: `infra/vercel/README.md`.
- **Banco:** PostgreSQL gerenciado (versão 17, mesma do compose), migrações pelo job de release usando `MIGRATE_DATABASE_URL`; RLS por `tenant_id` (ADR-0003).
- **Segredos:** só nas variáveis de ambiente do projeto na Vercel e nos GitHub Secrets; nunca no Git.

## 5. Build e imagens

- Contexto de build = raiz do monorepo; cada Dockerfile tem `<Dockerfile>.dockerignore` em lista de permissão.
- Estágio `manifests` copia só os `package.json` (via `infra/scripts/collect-manifests.sh`), então `npm ci` só roda de novo quando dependências mudam.
- `npm ci --workspace <app>` instala só o necessário; `.npmrc` libera install scripts apenas de `@swc/core` e `esbuild` (npm 11).
- Imagens apenas `linux/amd64` (o lockfile tem binários nativos Linux x64; arm64 exigiria regenerar o lockfile).
- Tags no CI: `ghcr.io/<owner>/resort3d-{api,guest,proxy}:<sha>` e `:main`.

## 6. Validação do C8 e dos demais contratos

### 6.1 Como validar o C8

| O quê | Comando (raiz do repositório) | No CI |
|---|---|---|
| `.env.example` × tabelas da seção 2 × `compose.yaml` × Dockerfile do guest × variáveis lidas pelo código | `npm run test:infra` | job `verify` (via `contracts:check`) |
| Compose válido em todos os perfis | `npm run env:init` e `docker compose --profile e2e --profile observability --profile mail config --quiet` | job `verify` |
| R3 usuário não root | `docker image inspect` e `npm run check:nonroot` (stack de pé) | jobs `images` e `restart-test` |
| R4, R5, R12 healthchecks e reinício | `npm run up` e `npm run test:restart` | job `restart-test` |
| R5 health | `curl http://localhost:8080/health/live` e `/health/ready` | `restart-test` |
| R6 logs sem dados pessoais | `docker compose logs --no-color > compose-logs.txt` e `sh infra/scripts/scan-logs-pii.sh compose-logs.txt` | job `e2e` |
| R1 sem segredos no Git | gitleaks | job `secrets-scan` |

No Windows sem Docker nativo, rode os comandos de `docker` pelo WSL: `wsl -d Ubuntu-24.04 -- <comando>`.

O teste `infra/test/runtime-contract.test.mjs` falha se: uma variável do `.env.example` não estiver na seção 2; uma variável da seção 2 não estiver em `.env.example`, `compose.yaml` ou nos `ARG` do Dockerfile do guest; o compose interpolar uma variável que o `.env.example` não lista; o código ler uma variável fora do contrato; um padrão da seção 2.1 divergir do `.env.example`; ou um segredo vier preenchido no exemplo. Ao criar uma variável, atualize a seção 2 e o `.env.example` no mesmo commit.

R7 a R10 dependem de revisão e dos testes da API; OTLP passa a ser verificável quando a API emitir telemetria. O isolamento entre tenants roda no job `verify` contra Postgres e Redis descartáveis (`TEST_DATABASE_URL`, `TEST_CACHE_URL`, só de teste) e o job reprova se algum teste for pulado.

### 6.2 Onde cada contrato é testado no CI (job `verify`)

| Contrato | Testes | Passo |
|---|---|---|
| C1 contraste e temas | `docs/design/tools/contrast.py check`; `packages/ui/test/theme.test.ts` e `tokens.test.tsx`; temas em `apps/api/test/contract/contracts.spec.ts` | `contracts:check`, `npm test` |
| C3 API do hóspede | `contracts.spec.ts` (exemplos de conformidade); `packages/api-client/test/contract.test.ts`; `apps/guest/test/contract.test.ts`; Redocly; `generate:check` | `npm test`, `npm run lint`, `contracts:check` |
| C5 manifesto de cena | `contracts.spec.ts` (schema e `scene/examples/conformance`); `seed:manifest:check` | `npm test`, `contracts:check` |
| C6 `SceneController` | `packages/scene/test/`; tipos no `typecheck` | `npm test`, `typecheck` |
| C7 `BookingEngineGateway` | `apps/api/test/contract/booking-engine-port.spec.ts`; exemplos de tipo no `typecheck` | `npm test`, `typecheck` |
| C8 runtime | seção 6.1 | `contracts:check` e jobs de compose |
| i18n (deriva de C2) | `generate:check` do `packages/i18n` | `contracts:check`, `npm test` |

## 7. Versionamento

Versão semântica. Mudança só por pedido ao Orquestrador (`docs/prompts/06-contratos.md`). **MAJOR:** remover ou renomear variável, mudar padrão de forma incompatível, mudar rota de health ou formato de log. **MINOR:** variável opcional nova, serviço novo, preencher um item reservado para S1. **PATCH:** texto e esclarecimentos.

## Changelog

- 1.3.0 (2026-12-12, S5-BE): novas variáveis opcionais da API do painel (C4), todas com padrão que mantém o comportamento anterior: `ADMIN_AUTH_DEV`, `ADMIN_OIDC_ISSUER`, `ADMIN_OIDC_AUDIENCE`, `ADMIN_OIDC_JWKS_URL`, `SECRETS_ENCRYPTION_KEY` e `STORAGE_UPLOAD_ENDPOINT`. As `STORAGE_*` já reservadas passam a ser lidas (a API usa o S3 para o upload do modelo 3D por URL pré-assinada); `/health/ready` continua sem verificar o storage. Nova migração `002_admin_panel.sql` (tabelas do painel com RLS). Pendência para o S5-OPS: endpoint S3 público com CORS para o PUT do navegador (`STORAGE_UPLOAD_ENDPOINT`) e proxy `/admin`. Compatível (MINOR).
- 1.2.0 (2026-12-12, S4-OPS): `APP_PUBLIC_URL` (opcional, vazia por padrão) para o link compartilhável `GET /v1/resorts/{slug}/share`; o proxy já encaminha `/v1/*` à API (sem mudança de rota) e o roteamento na Vercel está em `infra/vercel/README.md`. Compatível (MINOR).
- 1.1.0 (2026-12-09, S1-OPS): `DATABASE_URL`, `MIGRATE_DATABASE_URL` e `CACHE_URL` passam a ser lidas; `migrate` executa as migrações reais; `api` depende de `db` e `cache`; proxy encaminha as plantas SVG para a API. Nenhuma variável, rota de health ou formato de log mudou (compatível).
- 1.0.0 (2026-12-09): congelado no gate da F2 (F2-OPS). Seções 6 (validação) e 7 (versionamento); teste automático de `.env.example` contra o contrato; R6 delimitado aos serviços da aplicação e log do job `migrate` corrigido (`msg` → `message`); redação do banco de produção alinhada ao ADR-0006 (PostgreSQL gerenciado). Nenhuma variável, rota ou serviço mudou em relação à 0.1.1.
- 0.1.1 (2026-12-08): job `storage-init` (bucket público de assets); `cache` com uid 999; `config`/`build` sem `.env`; verificação de processos não root (F1-OPS ciclo 2).
- 0.1.0 (2026-12-08): primeira versão (F1-OPS), com seções dev (compose) e produção (Vercel + Postgres próprio).
