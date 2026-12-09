# Resort 3D · monorepo

SaaS B2B white label: o hóspede escolhe o quarto navegando no resort em 3D e segue para o checkout do motor de reservas que o resort já usa.

- Plano e fases: `docs/plan/f0-plano.md` · tarefas da F1: `docs/plan/f1-tarefas.md`
- Decisões: `docs/adr/` · Contratos: `contracts/` (runtime: `contracts/runtime.md`, C8) · Pareceres do QA: `docs/qa/`
- Guia para agentes: `CLAUDE.md` · Prompts: `docs/prompts/`

| Ambiente | Onde |
|---|---|
| Desenvolvimento | `docker compose` local (este README) |
| Teste | GitHub Actions (`.github/workflows/ci.yml`), imagens no GHCR, demo estática no GitHub Pages |
| Produção (alvo) | Vercel (front + API) com PostgreSQL gerenciado; preparado em `vercel.json` e `infra/vercel/README.md`, sem conta ainda |

## 1. Pré-requisitos

- **Docker Engine + Compose v2** (no Windows: dentro do WSL2, seção 2).
- **Node 22+ e npm 11** só para desenvolver fora do container (`npm ci` na raiz).
- Python 3.10+ só para `npm run contracts:check` (ferramenta de contraste do C1).

## 2. Instalar o Docker Engine no WSL2 (Ubuntu 24.04)

No PowerShell (administrador), uma vez:

```powershell
wsl --install -d Ubuntu-24.04
```

No terminal do Ubuntu:

```bash
sudo apt-get update
sudo apt-get install -y ca-certificates curl make
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" \
  | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null
sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo usermod -aG docker "$USER"
```

Feche e reabra o terminal (ou `wsl --shutdown` no PowerShell). Se o `systemd` não estiver ligado, acrescente em `/etc/wsl.conf`:

```ini
[boot]
systemd=true
```

Confira: `docker version` e `docker compose version`. As portas publicadas no WSL2 aparecem como `localhost` no Windows.

## 3. Subir tudo (um comando)

No Ubuntu (WSL), na raiz do repositório (ex.: `/mnt/c/Users/<você>/.../app`):

```bash
make up          # sem make: sh infra/scripts/dev.sh up   (ou: npm run up)
```

O primeiro `up` cria o `.env` a partir do `.env.example` com senhas aleatórias (`infra/scripts/init-env.sh`), constrói as imagens, cria o bucket de assets (job `storage-init`) e espera todos os healthchecks. `docker compose config` e `docker compose build` funcionam mesmo sem `.env`; já `db`, `cache` e `storage` se recusam a subir com senha vazia (rode `sh infra/scripts/init-env.sh`).

| URL (no navegador do Windows ou do WSL) | O quê |
|---|---|
| http://localhost:8080/resort-demo | App do hóspede contra a API real (motor fake) |
| http://resort-demo.localhost:8080/ · http://resort-teste.localhost:8080/ | Tenant pelo subdomínio (redireciona para `/<slug>`) |
| https://localhost:8443/resort-demo | O mesmo com TLS local (CA interna do Caddy; o navegador avisa) |
| http://localhost:8080/health/ready | Prontidão da API |
| http://localhost:8080/v1/resorts/resort-demo | API do hóspede (C3) |
| http://localhost:8080/media/_probe.txt | Bucket público de assets no S3 local (objeto de prova do `storage-init`) |

Só o `proxy` publica portas, e só em `127.0.0.1` (mude `PROXY_BIND` no `.env` para expor na rede).

### Outros alvos

| Comando | O que faz |
|---|---|
| `make down` | Para e remove os containers (mantém volumes) |
| `make reset` | Remove containers **e volumes** e sobe de novo do zero |
| `make seed` | Roda o job `migrate` (migrações + seed no Postgres) e reinicia a API |
| `make logs` / `make ps` | Logs (JSON) e estado dos serviços |
| `make config` | Valida o `compose.yaml` |
| `make e2e` | Sobe com `FAKE_ENGINE_SCENARIOS=enabled` e roda a suíte do QA no runner Playwright (precisa de `node_modules` Linux, ver 5) |
| `make restart-test` | Mata e reinicia cada serviço e mede a recuperação (≤ 60 s) |
| `npm run check:nonroot` | Confere que nenhum processo dos serviços roda como root |
| `docker compose --profile observability up -d` | Grafana LGTM em http://localhost:3001 (OTLP em `observability:4318`) |
| `docker compose --profile mail up -d` | Mailpit em http://localhost:8025 |

## 4. Desenvolver sem Docker

```bash
npm ci
npm run lint && npm run typecheck
npm test                 # unidade de apps/* e packages/* (o e2e não entra)
npm run contracts:check  # seed:manifest:check, lint:arch, generate:check (api-client, i18n), contraste C1, C8 e gate do audit
npm run test:e2e         # suíte Playwright do QA (tests/e2e)
npm run dev -w apps/api  # API em :3000
npm run dev -w apps/guest
```

## 5. E2E local contra o compose

O `node_modules` do checkout em `C:\` é do Windows, então a suíte roda no **PowerShell**, contra a stack que está no WSL. O WSL2 **desliga a VM quando fica ocioso** (nenhum processo Linux aberto) e a stack some no meio da suíte (`ERR_CONNECTION_REFUSED`). Mantenha o WSL acordado enquanto testa:

```powershell
# 1. Segura o WSL acordado (janela oculta; feche com Stop-Process quando terminar)
$keep = Start-Process wsl -ArgumentList '-d','Ubuntu-24.04','--','sleep','infinity' -WindowStyle Hidden -PassThru
# 2. Garante a stack de pé (idempotente)
wsl -d Ubuntu-24.04 --cd /mnt/c/Users/<você>/.../app -- sh infra/scripts/dev.sh up
# 3. Roda a suíte contra o proxy
$env:E2E_BASE_URL = "http://localhost:8080"; npm run test:e2e
# 4. Libera o WSL
Stop-Process $keep
```

Alternativa permanente (muda a configuração da máquina, decisão do dono do PC): em `%UserProfile%\.wslconfig`, seção `[wsl2]`, `vmIdleTimeout=-1`, e depois `wsl --shutdown`.

Para os cenários do motor fake por cabeçalho, suba com `FAKE_ENGINE_SCENARIOS=enabled sh infra/scripts/dev.sh up`. O serviço `e2e` do compose (`make e2e`) monta o checkout e usa o `node_modules` dele: serve ao CI (Linux) ou a um clone dentro do filesystem do WSL.

## 6. CI (GitHub Actions)

`.github/workflows/ci.yml`, em todo PR e na `main`:

1. **verify:** `npm ci` com cache → lint → typecheck → unidade → contratos → orçamento de bundle → `npm audit` (runtime: high+ bloqueia; dev: `critical` sempre bloqueia; `high` só com exceção válida em `infra/audit/exceptions.md`) → actionlint, hadolint e `docker compose config`.
2. **secrets-scan** (gitleaks no histórico) e **CodeQL**, em paralelo.
3. **images:** build de `api`, `guest`, `proxy`; usuário não root conferido; Trivy (HIGH/CRITICAL corrigíveis + segredos).
4. Com as imagens: **e2e** (compose com `FAKE_ENGINE_SCENARIOS=enabled`, runner Playwright, varredura de dados pessoais nos logs sempre, mesmo com e2e vermelho), **restart-test** (antes, confere que nenhum processo roda como root), **lighthouse** (4G emulado, 5 execuções, LCP mediano ≤ 2,5 s) e **k6** (roda quando `tests/e2e/load/availability.js` existir).
5. Só na `main`: **publish-ghcr** (`ghcr.io/<owner>/resort3d-*:<sha>` e `:main`, depois de e2e, reinício e gitleaks) e **Pages** (demo estática com MSW em `/<repo>/`; depende só do `verify` e do build da demo).

Configuração única no GitHub: *Settings → Pages → Source: GitHub Actions*. Artefatos de cada execução: relatório Playwright e traces, logs do compose, Lighthouse, k6, Trivy, gitleaks, relatório de reinício, bundle e `npm audit`.
