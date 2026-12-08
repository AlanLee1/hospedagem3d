# F1 · Fundações · envelopes de tarefa

Raiz do monorepo: `C:\Users\aland\OneDrive\Desktop\Claude\Hotelaria\app` (Git local, branch `main`).
Premissas vigentes: ADR-0001 a 0004 (React+Vite+R3F, NestJS, Postgres+Redis, RLS, compose local).
**Posse de pastas (evita conflito entre agentes):**
Design → `contracts/design-tokens/`, `docs/design/` · Backend → `apps/api/`, `contracts/api/`, `contracts/scene/scene-manifest.schema.json`, `contracts/scene/examples/`, `contracts/analytics/` · Frontend → `apps/guest/`, `apps/admin/`, `apps/widget/`, `packages/*`, `contracts/scene/scene-controller.ts`, `contracts/embed.md` · DevOps → arquivos da raiz (`package.json` só em `scripts`/`devDependencies`), `compose.yaml`, `infra/`, `.github/`, `Dockerfile`s, `.env.example`, `contracts/runtime.md` · QA → `tests/e2e/`, `docs/qa/`.
Quem precisa de algo fora da sua pasta abre pedido ao Orquestrador no relatório.

---

### Tarefa F1-DES · Fechar fundações de design e publicar C1/C2 (S1)
- Agente: Design
- Fase/Fatia: F1 (S1)
- Objetivo: o Frontend implementa S1 sem perguntar nada ao Design.
- Entradas: `../design/` (canvas, FigCraft, `tokens/`, `README.md`), C1/C2 em `06-contratos.md`.
- Saídas esperadas: `contracts/design-tokens/base.tokens.json`, `tenant-theme.schema.json`, `examples/tenant-theme.valid.json`, `examples/tenant-theme.bad-contrast.json` (+ resultado esperado do fallback); `docs/design/README.md` (inventário de telas e estados, fluxos), `docs/design/components.md` (C2 no formato do prompt 02 para os componentes de S1), `docs/design/i18n-s1.md` (chaves pt-BR, es, en), `docs/design/mudancas-v0.md`.
- Critérios de aceite: tokens com `color.action.cta = #A9521F`; estados do 3D com pista não cromática documentada; todos os estados (carregando, vazio, sem disponibilidade, erro, sem WebGL, lento, sucesso) inventariados para S1; tema ruim demonstra o fallback com números de contraste calculados; schema do tema só com os campos permitidos.
- Fora de escopo: código, telas de S2+ em alta fidelidade.
- Dependências: nenhuma.

### Tarefa F1-BE · Domínio, contratos C3/C4/C5/C7/C9 e FakeBookingEngine
- Agente: Backend
- Fase/Fatia: F1
- Objetivo: fonte confiável de quartos, disponibilidade e preço do resort fictício, por trás de contratos testáveis.
- Entradas: `06-contratos.md`, plano F0 seção 4 (resort fictício), ADR-0001/2/3.
- Saídas esperadas: `contracts/api/guest.openapi.yaml` (C3, OpenAPI 3.1, exemplos e Problem Details), `contracts/api/admin.openapi.yaml` (C4, rascunho), `contracts/scene/scene-manifest.schema.json` (C5) + `contracts/scene/examples/resort-demo.manifest.json` (120 quartos), `contracts/analytics/events.schema.json` (C9); `apps/api` NestJS com módulos `tenancy, catalog, availability, booking-handoff, analytics, assets` (camadas domain/application/adapters), value objects (`Money`, `DateRange`, `Occupancy`…), porta `BookingEngineGateway` (C7) + `FakeBookingEngine` (latência e falhas simuláveis), seed do resort fictício como fonte única (`apps/api/src/seed/`), endpoints `GET /v1/resorts/{slug}` e `GET /v1/resorts/{slug}/scene-manifest` e `POST availability-search` funcionando em memória (Postgres via adaptador pode ficar para S1), `/health/live` e `/health/ready`.
- Critérios de aceite: `npm test -w apps/api` verde; domínio sem import de framework (teste de arquitetura dependency-cruiser); cobertura do domínio ≥ 80%; OpenAPI valida (lint) e respostas dos endpoints implementados validam contra ele em teste; manifesto de exemplo valida contra C5; invariantes (datas, idades 0–17, quarto sem nó) testadas; fake nunca inventa preço quando falha.
- Fora de escopo: adaptador de motor real, painel, Postgres com RLS (vai na S1/S5, mas o esquema do repositório já deve prever `tenantId`).
- Dependências: nenhuma. Você é o único que roda `npm install` na raiz nesta onda.

### Tarefa F1-FE · Esqueleto do app, C6 e mock
- Agente: Frontend
- Fase/Fatia: F1
- Objetivo: app do hóspede navegável contra mock, com a porta 3D isolada.
- Entradas: C1 (`contracts/design-tokens`), C3 e C5 do Backend, `docs/design/`.
- Saídas esperadas: `contracts/scene/scene-controller.ts` (C6); `packages/domain` (estado do quarto a partir de filtros + disponibilidade), `packages/scene` (porta + `NullSceneController` + `Plan2DSceneController` mínimo + spike `ThreeSceneController` carregando um glTF de teste), `packages/api-client` (tipos gerados do OpenAPI), `packages/ui` (tokens → CSS vars, tema do tenant com fallback), `packages/i18n`; `apps/guest` Vite + React com rotas `/:slug`, estado na URL, MSW servindo o resort fictício, build estático.
- Critérios de aceite: `npm run build -w apps/guest` gera estático; `npm test` verde; nenhum import de `three` fora de `packages/scene` (regra de lint); tipos de API gerados, nenhum escrito à mão; JS inicial < 200 KB gzip sem o 3D (medido); spike documenta tempo de carga e tamanho.
- Fora de escopo: telas finais de S1, painel, widget.
- Dependências: F1-BE (OpenAPI e manifesto).

### Tarefa F1-OPS · Monorepo, compose, CI e C8
- Agente: DevOps
- Fase/Fatia: F1
- Objetivo: um comando sobe tudo; todo commit é testado no GitHub com o mesmo compose.
- Entradas: prompt 05, ADR-0004, `apps/api`, `apps/guest`.
- Saídas esperadas: Dockerfiles multi-stage não root (`apps/api`, `apps/guest`), `compose.yaml` (proxy Caddy, guest-web, api, migrate, db, cache, storage; perfis `observability`, `e2e`), `.env.example`, scripts `make`/npm equivalentes (`up`, `down`, `reset`, `seed`), `.github/workflows/ci.yml` (install com cache → lint → unit → contratos → build imagens → compose up → e2e → varredura de segredos/dependências → GHCR → Pages na `main`), `contracts/runtime.md` (C8).
- Critérios de aceite: YAMLs válidos (lint de workflow e de compose sem Docker: `actionlint` se disponível, ou validação de schema); healthchecks em todos os serviços; nenhuma credencial real no repositório; README com o passo a passo.
- Fora de escopo: nuvem; criar o repositório no GitHub (precisa do OK do Alan).
- Dependências: F1-BE e F1-FE. Limitação conhecida: o PC não tem Docker; registrar no relatório o que não pôde ser executado.

### Tarefa F1-QA · Estratégia de testes e esqueleto e2e
- Agente: QA
- Fase/Fatia: F1
- Objetivo: saber como cada fatia será aprovada antes de ela existir.
- Entradas: prompts 01 e 07, plano F0.
- Saídas esperadas: `docs/qa/estrategia.md` (níveis, matriz de dispositivos, dados de teste, checklist de parecer por tipo de entrega, como medir as metas), `tests/e2e` com Playwright configurado (projetos mobile e desktop, um perfil sem WebGL) e um teste de fumaça de S1 contra o build estático com mock.
- Critérios de aceite: estratégia cobre todas as metas transversais com o método de medição; teste de fumaça roda localmente e falha quando a rota quebra (quebra proposital demonstrada).
- Fora de escopo: e2e das fatias S2+.
- Dependências: estratégia sem dependências; teste de fumaça depende de F1-FE.

---

## Adendo (pedidos do QA, estrategia.md seção 11)
- **Frontend (F1-FE):** marcas de performance `r3d:plan2d-interactive`, `r3d:scene-requested`, `r3d:scene-ready` (User Timing); amostrador de quadros com `?perf=1`; padrão de `data-testid` da estratégia.
- **DevOps (F1-OPS):** jobs de Lighthouse CI, k6, teste de reinício, gitleaks e Trivy, com artefatos publicados.
- **Backend (F1-BE):** IDs estáveis, `X-Fake-Engine-Scenario` com `FAKE_ENGINE_SCENARIOS=enabled`, preço determinístico (repassado durante a execução).
- **Frontend (F1-FE), do Design:** pedido de mudança no C6: zoom limitado e callback `onProgress` em `load()`; revisão de viabilidade de `docs/design/components.md`.
