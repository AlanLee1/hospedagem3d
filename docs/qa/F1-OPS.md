# Parecer QA · F1-OPS

### Parecer QA F1-OPS · ciclo 2
- Resultado: **APROVADO COM RESSALVAS** (D01–D09 corrigidos e verificados; P01 e P02 corrigidos; CI verde na `main` de ponta a ponta com GHCR publicado e Pages no ar; 3 achados novos S4, sem S1/S2/S3 aberto)
- Data: 2026-12-09 · Commits retestados: `138369e` (D09), `670a1f1` (P02), `9f0c155` (P01), `38eb384` (D01–D08, C8 0.1.1)
- Escopo verificado: só os itens reprovados ou registrados no ciclo 1 (D01–D09, P01–P03) + regressão automatizada (unidade, e2e, reinício, varreduras, CI completo). Critérios de aceite 4 e A1 do envelope, que falharam no ciclo 1, reavaliados.
- Ambiente:
  - **Local (indicativo):** WSL2 Ubuntu 24.04, **clone limpo do GitHub** em `~/qa-ops2/hospedagem3d` (commit `38eb384`, sem `.env`, sem `node_modules`), projeto isolado `COMPOSE_PROJECT_NAME=r3dqa2 IMAGE_NAMESPACE=r3dqa2 PROXY_HTTP_PORT=18180 PROXY_HTTPS_PORT=18543`. A stack `resort3d` (outra, na porta 8080) ficou de pé e não foi tocada. E2E no Windows (checkout em `C:\`, suíte em `9f0c155`) contra a porta 18180. Ao fim, `docker compose down -v` só do projeto `r3dqa2`.
  - **CI GitHub (oficial):** run [48214212347](https://github.com/AlanLee1/hospedagem3d/actions/runs/48214212347) (push de `38eb384`), acompanhado com `gh run watch`: **success**, 6m15s.
- Evidências (scratchpad `C:\Users\aland\AppData\Local\Temp\claude\s\821157370743\scratchpad\`: `ci2-full.log`, `c2-e2e-18180-1.txt`, `c2-e2e-18180-2.txt`, `c2-e2e-break.txt`, `c2-npmtest.txt`, `lh2/`, `pages-*.png`; logs do WSL em `~/qa-ops2/`): detalhadas por defeito abaixo.
- Quebra proposital: (1) `check-nonroot.sh` com override `user: "0:0"` no `cache` → `FALHA cache: processo com uid 0`, rc 1; restaurado → ok. (2) `audit-dev-check.mjs` com relatórios simulados (`AUDIT_ALL_JSON`/`AUDIT_RUNTIME_JSON`): critical de dev fora da lista → rc 1; critical em runtime → rc 1; exceção válida → rc 0; exceção vencida → rc 1; severidade acima da aceita → rc 1. (3) Teste "/ abre o resort demo no modo inicial da regra" contra imagem `guest-web` reconstruída com `defaultViewMode` sempre `'plan'` → **falha** no `desktop-chrome` (`banner-slow` ausente) e passa nos outros perfis; regra restaurada → 3/3.
- Checklist DevOps (5.5): itens ok 4 (compose do zero só com o README; health checks e reinício; pipeline testa e publica GHCR e Pages sem passo manual; nenhum segredo no repositório, imagens ou logs, menor privilégio em todos os serviços) · não verificado 1 (backup e restauração: F4/F5, prompt 05). Do 5.1: CI verde; 2 testes pulados por desenho (guarda "sem WebGL" só roda no perfil `sem-webgl`); nenhum `.only`.

#### Reteste dos defeitos do ciclo 1
| ID | Sev. | Verificação | Resultado |
|---|---|---|---|
| F1-OPS-D01 | S2 | Clone limpo: `docker top r3dqa2-cache-1` → `999 redis-server`; `check-nonroot.sh` → api 1000, cache 999, db 70, guest-web 101, proxy 10002, storage 10001, rc 0. AOF gravando como 999 (`aof_last_write_status:ok`, arquivos `999:1000` em `/data/appendonlydir`). Também após reset e após o `restart-test`. CI: passo "Nenhum processo como root" no job de reinício, mesmos uids. Quebra proposital detectada (acima) | **corrigido** |
| F1-OPS-D02 | S3 | Run 48214212347: artefato `lighthouse` (1,9 MB) com `assertion-results.json` e 5 `lhr-*.json/html`; `if-no-files-found: error` no workflow | **corrigido** |
| F1-OPS-D03 | S3 | Workflow: passo de varredura com `if: always()`; no run rodou (`scan-logs-pii: 0 ocorrência`). O caminho "e2e vermelho" não foi exercitado no CI (e2e verde); a condição é estática e foi conferida no diff | **corrigido** |
| F1-OPS-D04 | S3 | `npm audit` local e CI: 0 vulnerabilidades; passo `audit:dev` bloqueante no `verify` (`audit-dev-check: ok`); `infra/audit/exceptions.md` vazio; gate testado com quebra proposital (5 casos acima) | **corrigido** (ver ressalva sobre a política de critical) |
| F1-OPS-D05 | S3 | Segui a seção 5 do README (`Start-Process wsl … sleep infinity` oculto, `E2E_BASE_URL`, `Stop-Process`): 2 execuções da suíte no Windows contra `r3dqa2` → **13 passaram, 2 pularam, 0 `ERR_CONNECTION_REFUSED`**, 9,0 s e 8,2 s | **corrigido** |
| F1-OPS-D06 | S4 | Clone sem `.env`: `docker compose config --quiet` rc 0; `docker compose build` rc 0 (20 s); `up cache` sem `.env` → recusa com "REDIS_PASSWORD vazio: rode infra/scripts/init-env.sh". Depois, `dev.sh up` criou `.env` 600 | **corrigido** |
| F1-OPS-D07 | S4 | `storage-init` Exited (0), usuário `rustfs`: bucket criado, leitura anônima, `_probe.txt`. Pelo proxy: `/media/_probe.txt` 200 `text/plain` corpo `ok`; objeto inexistente 404; listagem anônima `/media/` 403; `PUT` anônimo 403. Segundo `up` e `reset` (17 s) → 200 de novo. CI: `compose-up` agora exige `_probe.txt` | **corrigido** |
| F1-OPS-D08 | S4 | Workflow: `pages-deploy` `needs: [verify, pages-build]`; no run, o deploy terminou 02:36:25, antes de e2e e imagens | **corrigido** |
| F1-OPS-D09 | S4 | ADR-0004, prompts 04 e 05 citam RustFS; nenhuma menção a MinIO nos ADRs e prompts (a do C8 é histórica e explica a troca) | **corrigido** |
| F1-OPS-P01 | S2 | Teste reescrito segue `defaultViewMode`; verde no compose local 2/2 e no CI (13 passaram, 2 pularam); falha com a regra quebrada (acima). Novo teste `?view=plan` exige a planta em todo perfil | **corrigido** |
| F1-OPS-P02 | S3 | `overrides` na raiz: `cross-spawn@7.1.2`, `js-yaml@4.3.3` (`npm ls`); `npm audit` 0 local e no CI; `contracts:check` (drift do api-client) verde no CI | **corrigido** |
| F1-OPS-P03 | — | Não reproduzido de novo: `npm test` local 236/236 (8 workspaces); `verify` verde | fechado (não reproduzido) |

#### CI (estado real) · run 48214212347 (`38eb384`)
| Job | Estado | Observação |
|---|---|---|
| lint · unit · contratos | ✓ 57s | `audit:deps` e `audit:dev` bloqueantes, 0 vulnerabilidades; sem anotação de falha do audit |
| gitleaks (histórico) | ✓ 7s | |
| CodeQL | ✓ 1m13s | |
| build das imagens + Trivy | ✓ 2m22s | |
| build da demo (Pages) | ✓ 25s | |
| deploy da demo (Pages) | ✓ 9s | depende só de `verify` + `pages-build` (D08) |
| compose + e2e (QA) | ✓ 1m41s | 13 passaram, 2 pularam (guarda sem WebGL); varredura de PII rodou: 0 ocorrência |
| teste de reinício | ✓ 1m57s | `check-nonroot` ok (6 serviços); 12/12 em 6–7 s |
| Lighthouse CI (4G emulado) | ✓ 1m54s | artefato publicado; LCP 754–760 ms, mediana **755 ms** |
| carga k6 | ✓ 56s | pulado com aviso: `tests/e2e/load/availability.js` ainda não existe (pendência do QA) |
| publicar no GHCR | ✓ 45s | `ghcr.io/alanlee1/resort3d-{api,guest,proxy}` com tags `38eb384…` e `main` |

- **GHCR:** `gh api /users/AlanLee1/packages?package_type=container` → 403 (o token local do `gh` não tem o escopo `read:packages`; não alterei a autenticação). Conferido pelo registro, sem login: token anônimo de pull e `GET /v2/alanlee1/resort3d-{api,guest,proxy}/tags/list` → tags `38eb38472b3072554fd2c4f6413715746e88f458` e `main` nos 3; manifesto do SHA → 200. Os pacotes estão **públicos** (pull anônimo funciona); confirmar se é a visibilidade desejada.
- **Pages:** `https://alanlee1.github.io/hospedagem3d/` → 200, redireciona para `/hospedagem3d/resort-demo`. Playwright: 390 px abre em **Planta** com a planta visível (Bloco A, térreo, A-101…A-110); 1440 px abre em **3D** com o canvas e `scene-viewport` visíveis (regra do produto); `?view=plan` em 1440 px mostra a planta. Prints `pages-mobile.png`, `pages-desktop.png`, `pages-desktop-3d.png`, `pages-desktop-plan.png`.

#### Defeitos novos (achados na regressão)
| ID | Severidade | Título | Dono | Status |
|---|---|---|---|---|
| F1-OPS-D10 | S4 | Pages: deep link (`/hospedagem3d/resort-demo?view=plan`) responde **HTTP 404** com o HTML do app (fallback por `404.html`); no navegador funciona, mas monitor, prévia de link e crawler veem 404 | DevOps | registrado |
| F1-OPS-D11 | S4 | `restart-report.json` (e `compose-logs.txt`/`npm-audit.json`, se gerados localmente) caem na raiz e não estão no `.gitignore`; após `restart-test.sh` o clone fica com `?? restart-report.json` | DevOps | registrado |
| F1-OPS-P04 | S4 | Demo do Pages: o logo vem de `http://resort-demo.localhost/assets/logo.svg` (fixture gravada `apps/guest/src/mocks/fixtures/api-recording.json`) e falha (`net::ERR_FAILED` no console); o nome do resort aparece como texto | Frontend/Backend (seed e fixtures) | registrado |

#### Métricas (ciclo 2)
| Meta | Perfil | Medido | Limiar | Ciclo 1 | Situação |
|---|---|---|---|---|---|
| `make up` do zero (clone limpo, imagens já construídas sem `.env`) | WSL2 | 15 s (build 20 s) | < 1 min | 33 s | ok |
| `make reset` | WSL2 | 17 s | — | 19 s | ok |
| Recuperação kill/restart | WSL2 / CI | 3–7 s / 6–7 s | ≤ 60 s | 3–7 s / 6–7 s | ok |
| LCP mediano `/resort-demo` 4G | CI, Lighthouse 5× | 755 ms | ≤ 2,5 s | sem número | ok |
| Pipeline completo (com GHCR e Pages) | CI | 6m15s | < 15 min | ~8 min sem publicar | ok |
| `npm audit` (runtime + dev) | local e CI | 0 | 0 crítico | dev 3 critical, 2 high | ok |
| Processos como root | WSL2 / CI | 0 de 6 serviços | 0 | 1 (cache) | ok |
| Segredos do `.env` nos logs do compose | WSL2 | 0 (Postgres, Redis, S3) | 0 | 0 | ok |
| PII nos logs | WSL2 / CI | 0 / 0 | 0 | 0 / pulado | ok |
| E2E contra o compose | Windows → WSL2 (2×) / CI | 13 ✓ 2 pulados / 13 ✓ 2 pulados | 0 falha | 9 ✓ 1 ✗ | ok |
| Unidade | local | 236/236 | 100 % | 236/236 | ok |

- Ressalvas e itens para o backlog:
  - Política do audit: `infra/audit/exceptions.md` admite exceção de **critical** em dev (com prazo e dono); a estratégia 6.4 diz "0 crítico; high só com exceção". O texto atribui a regra a decisão do Orquestrador no ciclo 2; se confirmada, o QA alinha a 6.4 da `estrategia.md`. Hoje não há exceção, então não há efeito prático.
  - k6 continua pulado: script `tests/e2e/load/availability.js` é pendência do QA.
  - Backup e restauração do banco: F4/F5 (prompt 05).
  - D10, D11, P04 (S4).
- Riscos de qualidade observados:
  - D03 só foi verificado estaticamente: o ramo "e2e vermelho" não aconteceu neste run.
  - Imagens do GHCR públicas: ok para um repositório público de demo, mas convém decidir explicitamente antes de imagens com configuração de cliente.
  - O token do `gh` desta máquina não lê pacotes (`read:packages`); a verificação do GHCR foi pelo registro anônimo.
  - Continuam válidos do ciclo 1: Docker não reinicia container *unhealthy*; o teste de reinício só terá valor para db/cache/storage quando a API usar esses serviços (S1).
- Próximo passo: encaminhar ao Orquestrador para revisão. D10, D11 e P04 vão para o backlog; Orquestrador confirma a política de critical em dev.

---

### Parecer QA F1-OPS · ciclo 1
- Resultado: **REPROVADO** (1 defeito S2 de infraestrutura aberto: F1-OPS-D01; o pipeline ainda não chegou ao fim verde nem publicou GHCR/Pages)
- Data: 2026-12-08 · Relatório analisado: relatório de entrega F1-OPS do Agente de DevOps (resumo repassado pelo Orquestrador: compose com proxy Caddy, guest-web nginx, api, migrate, db Postgres, cache Redis, storage RustFS; perfis observability/mail/e2e; Dockerfiles não root; `.env.example`; `Makefile` e `infra/scripts/dev.sh`; `restart-test.sh`; `scan-logs-pii.sh`; `ci.yml`; C8 v0.1.0; `vercel.json` e `infra/vercel/README.md`; problemas declarados: e2e desktop, teste do guest instável, `npm audit` crítico em devDependencies, exceção Trivy do Caddy)
- Escopo verificado: critérios de aceite e saídas do envelope F1-OPS e do Adendo (`docs/plan/f1-tarefas.md`); checklist DevOps da estratégia (5.5 / seção 7); prompt 05 (topologia, menor privilégio, metas); ADR-0004 e ADR-0006; C8 `contracts/runtime.md` 0.1.0; README seções 1–6.
- Ambiente:
  - **Local (indicativo):** Docker Engine 29.10.1 + Compose v5.8.1 no WSL2 Ubuntu 24.04. Para não derrubar a stack `resort3d` que já estava de pé (outro agente fazia o reteste da F1-FE), a verificação "do zero" foi feita num **clone limpo do GitHub** dentro do filesystem do WSL (`~/qa-ops/hospedagem3d`, commit `88528ae`, sem `.env`, sem `node_modules`), num projeto isolado: `COMPOSE_PROJECT_NAME=r3dqa IMAGE_NAMESPACE=r3dqa PROXY_HTTP_PORT=18080 PROXY_HTTPS_PORT=18443`. Só os comandos do README foram usados (`make` não está instalado no WSL; usei a alternativa documentada `sh infra/scripts/dev.sh <alvo>`).
  - **CI GitHub (oficial):** run [48163016415](https://github.com/AlanLee1/hospedagem3d/actions/runs/48163016415) (commit `88528ae`) e run [48163430849](https://github.com/AlanLee1/hospedagem3d/actions/runs/48163430849) (commit `57310c9`, e2e ajustado pelo reteste da F1-FE). Estado de cada job na seção "CI".
- Evidências (caminhos locais em `C:\Users\aland\AppData\Local\Temp\claude\s\821157370743\scratchpad\`, logs do WSL em `~/qa-ops/`):
  - Subida do zero: `sh infra/scripts/dev.sh up` no clone limpo → `init-env.sh` criou o `.env` (permissão 600) com 4 segredos aleatórios, 6 serviços **healthy** e `migrate` `Exited (0)` em **33 s** (cache de camadas do daemon quente). `docker compose build --no-cache --pull` das 3 imagens: **27 s** (cache de download do npm e imagens base locais; não é "máquina limpa" de verdade, ver Riscos).
  - Reset: `sh infra/scripts/dev.sh reset` → **19 s**, rc 0, volume `r3dqa_db-data` recriado (CreatedAt 18:24:13), todos healthy.
  - Fumaça pelo proxy (`curl.sh`, `c2.sh`): `/proxy/healthz` 200; `/health/live` 200; `/health/ready` 200 (`{"status":"ok","checks":{"catalog":…,"booking-engine":…}}`); `/v1/resorts/resort-demo` e `/resort-teste` 200 JSON; `/v1/resorts/nao-existe` 404 `application/problem+json`; `/resort-demo` 200 HTML; `/scene-manifest` 200; `POST availability-search` 200; com `X-Fake-Engine-Scenario: down` → 200 no padrão (`disabled`) e 503 na stack com `enabled`; `Host: resort-teste.localhost` → 302 para `/resort-teste`; `https://localhost:18443/resort-demo` 200 (CA interna); JS com hash → `Cache-Control: public, max-age=31536000, immutable` e `Content-Encoding: zstd`; sem cabeçalho `Server`.
  - Usuários (`docker top` / `docker exec id`): proxy uid 10002, api uid 1000, guest-web uid 101, storage uid 10001, db processos uid 70 (postgres) — **cache: `redis-server` roda como root** (F1-OPS-D01).
  - Exposição: só `r3dqa-proxy-1` publica portas (`127.0.0.1:18080`, `127.0.0.1:18443`); rede `backend` com `Internal=true`; a API não resolve DNS externo (`wget https://example.com` → `bad address`).
  - Reinício: `infra/scripts/restart-test.sh` no clone → **12/12 ok, 3–7 s** cada, fumaça 200/200, rc 0 (`~/qa-ops/restart-report.json`). Além do script, **queda real** (SIGKILL no PID do processo pelo host, sem `compose start`): api, guest-web e proxy voltaram sozinhos pela política `unless-stopped` (RestartCount 0→1) e ficaram healthy em 5–6 s. CI: `restart-report.json` do run 48163016415 com 12/12 ok em 6–7 s.
  - Segredos: gitleaks não instalado no WSL (só no CI). Varredura por grep no histórico inteiro (`git log -p --all`): nenhum `.env`, chave privada, token GitHub/AWS/Slack ou `PASSWORD=`/`SECRET=`/`TOKEN=` com valor; os valores do `.env` local não aparecem em nenhuma revisão. Imagens: nenhum `.env`, `*.pem` ou `*.key` fora de `/usr/share`, `/etc/ssl` e `node_modules` nas 3 imagens. Logs do compose: `scan-logs-pii.sh` → 0 ocorrência; senha do Postgres não aparece nos logs. CI: gitleaks verde nos dois runs; Trivy (run 48163016415) **0 HIGH/CRITICAL** em api, guest e proxy (exceção registrada `CVE-2026-78661 exp:2027-01-31` para o x/net do Caddy, conforme 6.4 "high só com exceção e prazo").
  - E2E contra o compose (Windows, `E2E_BASE_URL`), commit `57310c9` da suíte: `e2e-8080-c.txt` e `e2e-18080-c.txt` → **9 passaram, 1 falhou, 2 pularam** nas duas stacks; falha determinística em `[desktop-chrome] / abre o resort demo` (planta `hidden`, a página abre em 3D). Contra `vite preview` + MSW (`e2e-preview.txt`): 10 passaram, 2 pularam. Execuções anteriores (`e2e-8080.txt`, `-b`) tiveram `ERR_CONNECTION_REFUSED` porque a VM do WSL desligou por ociosidade no meio da suíte (F1-OPS-D05).
  - Teste do guest "instável": `npm test -w apps/guest` 3× → 21/21 em todas (7 s, 5 s, 5 s); `npm test` completo 2× → 8 workspaces verdes, 236 testes, 16 s cada; job `verify` do CI verde. **Não reproduzido** em 5 execuções.
  - `npm audit` local: 0 em dependências de runtime; **3 critical + 2 high em devDependencies**, todas via `@hey-api/openapi-ts@0.99.0` (dependência direta de `packages/api-client`): `cross-spawn` (injeção de comando/argumento no Windows), `@hey-api/shared`, `@hey-api/json-schema-ref-parser`, `js-yaml` (CPU quadrática).
- Quebra proposital (suítes novas): não se aplica (a entrega não traz suíte de teste nova; o `restart-test.sh` foi exercitado com queda real, acima).
- Checklist: DevOps (5.5) · itens ok 2 (compose do zero só com o README; health checks e reinício automático) · falha 2 (pipeline sem publicação de GHCR/Pages; "nenhum segredo nas imagens" ok, mas menor privilégio falha em `cache`) · não verificado 1 (backup e restauração: F4/F5 pelo prompt 05, fora do envelope F1). Do 5.1: CI não está verde (ver seção CI); nenhum `.only`/`.skip` novo introduzido pelo DevOps.

#### Critérios de aceite (envelope F1-OPS + Adendo)
| # | Critério | Resultado | Evidência |
|---|---|---|---|
| 1 | Dockerfiles multi-stage não root (`apps/api`, `apps/guest`) | ok | api 5 estágios, runtime sem npm/yarn, `USER 1000:1000`; guest build Node → nginx-unprivileged `USER 101:101`; proxy `USER 10002`. Job `images` confere `Config.User` e passa; hadolint limpo no CI |
| 2 | `compose.yaml` com proxy, guest-web, api, migrate, db, cache, storage e perfis `observability`, `e2e` | ok (com desvio aceito) | 7 serviços + perfis `observability`, `mail`, `e2e`; `admin-web` pendente (S5, sem `apps/admin`); storage RustFS no lugar do MinIO, registrado no C8 e no ADR-0006 (ADR-0004 ainda cita MinIO, D09) |
| 3 | `.env.example` e scripts `up`, `down`, `reset`, `seed` | ok | `Makefile`, `dev.sh` e `npm run up/down/reset/seed`; up 33 s, reset 19 s no clone limpo |
| 4 | `ci.yml`: install → lint → unit → contratos → build → compose up → e2e → segredos/dependências → GHCR → Pages | **falha** | Todos os jobs existem e rodam; e2e vermelho nos runs 1 e 2 ⇒ `publish-ghcr` e `pages-deploy` pulados; Pages responde 404 em `https://alanlee1.github.io/hospedagem3d/`. A causa do vermelho é da suíte e2e (P01), não da infraestrutura, mas o critério "sem passo manual, publicando" não está atendido |
| 5 | `contracts/runtime.md` (C8) | ok | v0.1.0 com R1–R12, variáveis por alvo (dev/CI/Vercel), topologia, build; bate com o `compose.yaml` |
| 6 | YAMLs válidos (actionlint, validação do compose) | ok | actionlint e hadolint verdes no CI; `docker compose … config --quiet` verde no CI; local `compose up` sem erro |
| 7 | Healthchecks em todos os serviços | ok | Todos os serviços de longa duração com healthcheck; jobs `migrate`/`e2e` com `disable: true` e saída 0 (C8 R4) |
| 8 | Nenhuma credencial real no repositório | ok | grep no histórico, `.env` ignorado e com 600; gitleaks verde no CI |
| 9 | README com o passo a passo | ok com ressalva | Subi do zero só com o README; falta avisar que o WSL desliga quando ocioso e derruba o acesso pelo Windows (D05) |
| A1 | Adendo: jobs Lighthouse CI, k6, teste de reinício, gitleaks, Trivy **com artefatos publicados** | parcial | Jobs existem e passaram; `restart-report`, `trivy`, `gitleaks`, `e2e-report` publicados; **artefato do Lighthouse não é publicado** (D02); k6 pulado porque `tests/e2e/load/availability.js` ainda não existe (pendência do QA, não do DevOps) |

#### CI (estado real)
| Job | Run 48163016415 (`88528ae`) | Run 48163430849 (`57310c9`) |
|---|---|---|
| lint · unit · contratos | ✓ 1m10s (passo "npm audit completo" falha com `continue-on-error`, gera anotação X) | ✓ 1m26s (mesma anotação do audit) |
| gitleaks (histórico) | ✓ 10s | ✓ 11s |
| CodeQL | ✓ 1m4s | ✓ 1m11s |
| build das imagens + Trivy | ✓ 2m46s, 0 HIGH/CRITICAL | ✓ 1m46s |
| build da demo (Pages) | ✓ 16s | ✓ 28s |
| compose + e2e (QA) | ✗ 3m6s: `[desktop-chrome]` "/ abre o resort demo" e "planta interativa, lista e 3D" falham também no retry; 8 passaram, 2 pularam; passo de varredura de PII **pulado** (D03) | ✗ 2m0s: só `[desktop-chrome]` "/ abre o resort demo" falha (também no retry; planta `hidden`); 9 passaram, 2 pularam; varredura de PII **pulada** de novo (D03) |
| teste de reinício | ✓ 2m13s, 12/12 em 6–7 s | ✓ 2m8s |
| Lighthouse CI (4G emulado) | ✓ 2m3s (asserção LCP ≤ 2,5 s passou; relatório não publicado, D02) | ✓ 2m4s (sem artefato `lighthouse`, D02) |
| carga k6 | ✓ 42s (pulado: script ausente) | ✓ 45s (pulado: script ausente) |
| publicar no GHCR | – pulado (depende de e2e) | – pulado (depende de e2e) |
| deploy da demo (Pages) | – pulado (depende de e2e) | – pulado; `https://alanlee1.github.io/hospedagem3d/` → 404 |

#### Defeitos de infraestrutura (F1-OPS, dono: DevOps)
| ID | Severidade | Título | Status |
|---|---|---|---|
| F1-OPS-D01 | S2 | `cache` (Redis) roda como root: o `command: sh -c "exec redis-server …"` pula a troca de usuário do entrypoint oficial | aberto |
| F1-OPS-D02 | S3 | Relatório do Lighthouse CI não vira artefato (`.lighthouseci/` é pasta oculta; `upload-artifact` ignora ocultos e `if-no-files-found: ignore` esconde a falha) | aberto |
| F1-OPS-D03 | S3 | Varredura de dados pessoais nos logs não roda quando o e2e falha (passo sem `if: always()`) | aberto |
| F1-OPS-D04 | S3 | Gate do `npm audit` no CI mais fraco que a estratégia: bloqueia só runtime (`--omit=dev`); 3 críticos em devDependencies passam sem exceção registrada (a meta 6.4 é "0 crítico") | aberto · decisão do Orquestrador |
| F1-OPS-D05 | S3 | README (seção 5) manda rodar o e2e no Windows contra a stack do WSL, mas a VM do WSL desliga ociosa e todas as portas somem no meio da suíte (`ERR_CONNECTION_REFUSED`) | aberto |
| F1-OPS-D06 | S4 | `docker compose build`/`config` sem `.env` falham na interpolação dos segredos (`:?`), mesmo sem precisar deles; só funciona depois do `init-env.sh` | registrado |
| F1-OPS-D07 | S4 | `/media/*` responde 403: o bucket `resort3d-assets` não é criado no `up` (o C8 diz "pronto para S1") | registrado |
| F1-OPS-D08 | S4 | `pages-deploy` depende de `e2e`: qualquer falha do e2e (mesmo de suíte) impede a demo estática, que não usa o compose | registrado (sugestão: depender de `verify`/`pages-build`) |
| F1-OPS-D09 | S4 | ADR-0004 e prompt 05 ainda citam MinIO; o compose usa RustFS (C8 e ADR-0006 já atualizados) | registrado · Orquestrador |

#### Defeitos de produto e de suíte (fora da entrega F1-OPS; não contam para este parecer, encaminhados ao Orquestrador)
| ID | Severidade | Título | Dono | Status |
|---|---|---|---|---|
| F1-OPS-P01 | S2 | E2E `[desktop-chrome] / abre o resort demo` exige planta 2D visível, mas em lg+ com WebGL e rede rápida o produto abre em 3D (`defaultViewMode`); passa no `vite preview` + MSW só porque o mock é lento o bastante para ativar `slow`. Falha determinística contra o compose (local 2/2; CI: run 1 e run 2, ambos também no retry). Bloqueia CI verde, GHCR e Pages | QA (suíte `tests/e2e`) | aberto |
| F1-OPS-P02 | S3 | `@hey-api/openapi-ts@0.99.0` traz 3 critical + 2 high (`cross-spawn` no Windows, `js-yaml`) em devDependencies de `packages/api-client` | Frontend | aberto |
| F1-OPS-P03 | — | Teste do guest "instável na execução completa": não reproduzido (guest 3/3, suíte completa 2/2, CI verde) | Frontend | não reproduzido; reabrir com nome do teste e log |

#### Métricas
| Meta | Perfil | Medido | Limiar | Baseline | Situação |
|---|---|---|---|---|---|
| `make up` com cache | WSL2, clone limpo | 33 s | < 1 min | — | ok |
| `make up` máquina limpa | WSL2, `build --no-cache` (cache npm e imagens base locais) | 27 s de build + 33 s de up | < 10 min | — | ok indicativo (máquina não era limpa) |
| `make reset` | WSL2 | 19 s | — | 63 s (relatório do DevOps) | ok |
| Recuperação após kill/restart | WSL2 / CI | 3–7 s / 6–7 s | ≤ 60 s | 5–7 s | ok |
| Recuperação após queda real (sem `compose start`) | WSL2 | 5–6 s (api, guest-web, proxy) | ≤ 60 s | — | ok |
| LCP mediano `/resort-demo` 4G | CI, Lighthouse 5× | asserção ≤ 2,5 s passou; valor não publicado (D02) | ≤ 2,5 s | — | ok sem número |
| Pipeline completo | CI run 1 | ~8 min (sem GHCR/Pages) | < 15 min | — | ok |
| Trivy HIGH/CRITICAL corrigíveis | CI | 0 / 0 / 0 (1 exceção com prazo) | 0 | — | ok |
| gitleaks | CI | 0 | 0 | — | ok |
| `npm audit` | local | runtime 0; dev 3 critical, 2 high | 0 crítico | — | falha (D04, P02) |

- Ressalvas e itens para o backlog: D06–D09 (S4). Backup e restauração do banco (checklist 5.5) ficam para F4/F5, como diz o prompt 05; registrar no backlog. `admin-web` entra em S5. k6 depende do script do QA (`tests/e2e/load/availability.js`).
- Riscos de qualidade observados:
  - Docker não reinicia container **unhealthy** (só container morto): uma API travada mas viva fica fora até intervenção. Aceitável no dev; registrar para o servidor do piloto (F5).
  - O CI só confere usuário não root nas 3 imagens próprias; imagens de terceiros (db, cache, storage) ficam sem verificação, por isso D01 passou despercebido. Sugestão: conferir `docker top` dos serviços em execução no job `restart-test`.
  - O tempo "máquina limpa" medido aqui é otimista (cache npm do BuildKit e imagens base já no daemon); o número oficial é o do job `images` no CI (2m46s com cache GHA).
  - A API de F1 não depende de db/cache/storage: o teste de reinício com `EXPECT_DB_READINESS=true` só terá valor em S1.
- Próximo passo: DevOps corrige D01 (obrigatório), D02, D03 e D05 (recomendados); Orquestrador decide D04 e encaminha P01 ao QA da suíte e2e e P02 ao Frontend. Reteste: D01–D05 + um run completo verde na `main` com GHCR publicado e Pages respondendo.

#### F1-OPS-D01 · `cache` (Redis) roda como root · S2
- Ambiente/projeto: compose local WSL2, clone limpo `88528ae`, projeto `r3dqa`.
- Passos: 1. `sh infra/scripts/dev.sh up`. 2. `docker top r3dqa-cache-1 -o user,pid,comm`.
- Esperado: processo `redis-server` com usuário não root (`redis`, uid 999), como acontece com a imagem oficial quando o comando começa por `redis-server`.
- Obtido: `root 1034 redis-server`. O `command: ["sh", "-c", "exec redis-server …"]` faz o entrypoint oficial ver `sh` como primeiro argumento e não trocar de usuário. db (uid 70), storage (10001) e as imagens próprias estão ok.
- Evidência: saída de `c2.sh` (`docker top`); `compose.yaml`, serviço `cache`.
- Contrato ou critério violado: prompt 05 "Menor privilégio: containers não root"; pedido de verificação do envelope (containers não root). Correção sugerida: `user: "999:1000"` no serviço, ou passar a senha sem `sh -c` (ex.: arquivo de configuração gerado ou `command: ["redis-server", "--requirepass", "${REDIS_PASSWORD}"]` com interpolação do compose).

#### F1-OPS-D02 · Relatório do Lighthouse não é publicado · S3
- Ambiente/projeto: CI, run 48163016415, job "Lighthouse CI (4G emulado)".
- Passos: 1. Abrir os artefatos do run. 2. `gh run download 48163016415 -n lighthouse`.
- Esperado: artefato `lighthouse` com os 5 `lhr-*.json` (Adendo: "com artefatos publicados"; README seção 6 promete o artefato).
- Obtido: `no artifact matches`; o job loga "Dumping 5 reports to disk at …/.lighthouseci" mas o `upload-artifact` (v7) ignora arquivos ocultos por padrão e `if-no-files-found: ignore` silencia.
- Evidência: lista de artefatos do run (gitleaks, github-pages, e2e-report, trivy, verify-reports, restart-report, images, *.dockerbuild).
- Contrato ou critério violado: Adendo F1-OPS. Correção sugerida: `include-hidden-files: true` ou `outputDir` sem ponto.

#### F1-OPS-D03 · Varredura de PII nos logs pulada quando o e2e falha · S3
- Ambiente/projeto: CI, run 48163016415, job "compose + e2e (QA)".
- Passos: 1. Ver os passos do job com o e2e vermelho.
- Esperado: a varredura de logs roda sempre (é justamente quando algo falha que o log é mais rico).
- Obtido: passo "Varredura de dados pessoais nos logs" com status `-` (pulado); só "Logs do compose" tem `if: always()`.
- Evidência: `gh run view 48163016415`.
- Contrato ou critério violado: C8 R6 ("verifica-se com scan-logs-pii no job e2e"); checklist 5.5 "nenhum segredo/dado pessoal nos logs".

#### F1-OPS-D04 · Gate do `npm audit` diverge da estratégia · S3
- Ambiente/projeto: CI (`verify`) e local.
- Passos: 1. `npm audit --json` na raiz.
- Esperado (estratégia 6.4): `npm audit --audit-level=high`, 0 crítico; high só com exceção registrada e prazo.
- Obtido: o CI bloqueia só `--omit=dev`; o relatório completo (3 critical, 2 high) roda com `continue-on-error` e não tem exceção registrada como a do Trivy.
- Evidência: log do job `verify` ("5 vulnerabilities (2 high, 3 critical)"; passo "npm audit completo" exit 1 sem bloquear).
- Contrato ou critério violado: estrategia.md 6.4. Decisão do Orquestrador: ou o DevOps registra exceção com prazo (como no `.trivyignore`), ou a política muda na estratégia para "runtime bloqueia, dev com prazo".

#### F1-OPS-D05 · E2E no Windows contra o compose perde a conexão quando o WSL desliga · S3
- Ambiente/projeto: Windows 11 + WSL2 Ubuntu 24.04, stacks `resort3d` e `r3dqa`.
- Passos: 1. Subir a stack com `wsl -d Ubuntu-24.04 -- …` e fechar a sessão. 2. No PowerShell, `$env:E2E_BASE_URL="http://localhost:8080"; npm run test:e2e`.
- Esperado: stack acessível enquanto estiver "de pé" (README seção 5).
- Obtido: depois de alguns segundos sem processo do WSL aberto, a VM desliga; `Invoke-WebRequest http://localhost:8080` → "Impossível conectar-se"; no WSL, todos os containers aparecem "Up 3 seconds" ao religar. A suíte falhou com `ERR_CONNECTION_REFUSED` em 5–10 testes; com uma sessão `wsl … sleep 900` aberta, a mesma suíte passou 9/10.
- Evidência: `e2e-8080.txt`, `e2e-8080-b.txt`, `e2e-18080-b.txt` (recusa) × `e2e-8080-c.txt`, `e2e-18080-c.txt` (sem recusa).
- Contrato ou critério violado: README "seguindo só o README". Correção sugerida: documentar manter um terminal do WSL aberto ou `vmIdleTimeout=-1` em `%UserProfile%\.wslconfig` (decisão do Alan, mexe na configuração da máquina).

#### F1-OPS-P01 · E2E desktop depende de a rede ser "lenta" · S2 (suíte e2e, fora da F1-OPS)
- Ambiente/projeto: `desktop-chrome`, compose local (8080 e 18080) e CI runs 48163016415 / 48163430849.
- Passos: 1. Stack de pé. 2. `E2E_BASE_URL=http://localhost:8080 npm run test:e2e`.
- Esperado: a suíte reflete a regra do produto: em lg+ com WebGL e rede normal, `defaultViewMode` abre em **3D** (`packages/domain/src/quality.ts`).
- Obtido: `specs/s1-smoke.spec.ts` "/ abre o resort demo" chama `expectPlanInteractive` e espera a planta visível; contra a API real (rápida) a página abre em 3D e a planta fica `hidden` (print `tests/e2e/test-results/s1-smoke-S1-·-fumaça-abre-o-resort-demo-desktop-chrome/test-failed-1.png`). Contra o MSW passa porque a resposta demora o bastante para `slow=true`.
- Contrato ou critério violado: nenhum do produto; a suíte não é determinística em relação à latência. Não editado (pasta do QA da suíte e2e).
