# CLAUDE.md

Guia para o Claude Code trabalhar neste repositório. Escrito em português, como a documentação do projeto.

## Produto

**Resort 3D** (`resort3d`): SaaS B2B white label. O hóspede escolhe o quarto navegando no resort em 3D (ou na planta 2D / lista) e segue para o checkout do motor de reservas que o resort já usa (handoff por deep link). Multi-tenant: cada resort é um tenant. Resort fictício de seed: `resort-demo` (Foz do Iguaçu, 3 blocos × 4 andares × 10 quartos = 120 quartos, 6 categorias, 8 POIs) e `resort-teste` (12 quartos, só para testar isolamento).

Idiomas da UI: pt-BR, es, en. Moeda: BRL.

## Layout do workspace

O Git fica em `app/` (este diretório), com remoto `AlanLee1/hospedagem3d` no GitHub (branch `main`). Faça `git pull --rebase` antes de commitar; outros agentes trabalham no mesmo repositório. A pasta irmã `../design/` (fora do Git) guarda o canvas do Claude Design, o arquivo FigCraft, os geradores Python das telas e os tokens de origem; ver `../design/README.md`.

```
app/
  apps/
    api/            API NestJS (monólito modular, hexagonal)          @resort3d/api
    guest/          App do hóspede (Vite + React 19 + TS)              @resort3d/guest
  packages/
    api-client/     Cliente e tipos GERADOS do OpenAPI C3              @resort3d/api-client
    domain/         Regras puras de UI (estado do quarto, busca na URL, ordenação); sem React, sem Three
    scene/          Porta SceneController (C6) + adaptadores Null / Plan2D (SVG) / Three (WebGL, lazy)
    ui/             Design system: tokens C1 como CSS vars, tema do tenant com fallback de contraste, componentes C2
    i18n/           Mensagens pt-BR/es/en geradas de docs/design/i18n-s1.md + formatação Intl
    tooling/        tsconfig base e ESLint compartilhados do front (inclui a regra "sem three fora de scene")
  tests/e2e/        Suíte Playwright do QA (fluxos S1–S7, axe)
  infra/            Proxy Caddy, nginx do guest-web, scripts do compose, Lighthouse, Trivy, preparo da Vercel
  .github/          CI no GitHub Actions (verify, segurança, imagens, GHCR, Pages)
  compose.yaml      Stack local completa (ADR-0004)
  contracts/        Contratos versionados entre agentes (fonte única de tipos)
  docs/             Plano, ADRs, prompts dos agentes, design (C2), pareceres de QA e revisões
```

npm workspaces (`apps/*`, `packages/*`, `tests/*`); sem Turborepo/Nx. Os pacotes internos exportam `src/*.ts` direto (sem build intermediário).

## Comandos

Node ≥ 22 (o PC de desenvolvimento roda Node 26 / npm 11). Rodar da raiz `app/`.

```powershell
npm install
npm run build        # todos os workspaces
npm test             # apps e packages (vitest); e2e fica em npm run test:e2e
npm run lint         # ESLint + Redocly + dependency-cruiser (na API)
npm run typecheck
npm run contracts:check  # manifestos do seed, arquitetura, drift do api-client, contraste C1 (precisa de Python)
npm run test:e2e     # suíte Playwright do QA (E2E_BASE_URL aponta para o compose ou outro alvo)
```

Stack completa local com docker compose (Docker Engine no WSL2; detalhes em `README.md`):

```powershell
npm run env:init     # cria .env a partir de .env.example
npm run up           # ou make up: proxy Caddy, guest-web, api, migrate, db, cache, storage
npm run down
```

Com o compose de pé: app em `http://localhost:8080/resort-demo`, tenant por subdomínio em `http://resort-demo.localhost:8080/`, API em `http://localhost:8080/v1/...`. Perfis extras: `observability` (Grafana LGTM), `mail` (Mailpit), `e2e`.

Por workspace, use `-w <caminho ou nome>`:

| Comando | O que faz |
|---|---|
| `npm run dev -w apps/api` | API em `http://localhost:3000` com recarga (tsx watch) |
| `npm test -w apps/api` | Unidade + contrato + arquitetura + cobertura (gate ≥ 80 % no domínio) |
| `npm run test:unit -w apps/api` | Só os `*.spec.ts` de `src/` |
| `npm run lint:arch -w apps/api` | Regras de camadas (dependency-cruiser) |
| `npm run lint:openapi -w apps/api` | Lint dos OpenAPI C3/C4 |
| `npm run seed:manifest -w apps/api` | Regenera `contracts/scene/examples/*.manifest.json` a partir do seed (`:check` no CI) |
| `npm run dev -w apps/guest` | App do hóspede no Vite; sem `VITE_API_BASE_URL`, usa mock MSW |
| `npm run build -w apps/guest` / `npm run preview -w apps/guest` | Build estático e preview na porta 4173 |
| `npm run mocks:record -w apps/guest` | Regrava fixtures do mock a partir da API compilada (rode `npm run build -w @resort3d/api` antes) |
| `npm run generate -w packages/api-client` | Regenera os tipos a partir de `contracts/api/guest.openapi.yaml` |
| `npm run generate -w packages/i18n` | Regenera `messages.gen.ts` a partir de `docs/design/i18n-s1.md` |
| `npm test -w tests/e2e` | Playwright (`npm run browsers:install -w tests/e2e` na primeira vez) |

Um teste só: `npx vitest run <caminho-do-arquivo>` dentro do workspace, ou `npm test -w apps/api -- <filtro>`.

Variáveis de ambiente: contrato de runtime C8 em `contracts/runtime.md` e `.env.example`; detalhes da API e do guest nos READMEs de cada app. A API lê só variáveis de ambiente; health em `GET /health/live` e `/health/ready`; logs em JSON no stdout com `traceId` e `tenantId`.

### O que ainda não existe

- **A API ainda não usa o banco:** o compose já sobe Postgres, Redis e S3, mas todos os adaptadores de saída são em memória (`adapters/out/memory`, `InMemoryAvailabilityCache`) e o seed vive na memória da API. RLS com `tenant_id` (ADR-0003) entra com o adaptador Postgres.
- **API na Vercel:** o entrypoint serverless ainda não existe; o pedido ao Backend está em `infra/vercel/README.md`. O app do hóspede já tem `vercel.json` pronto.
- **Contas da Vercel e do provedor de Postgres não configuradas.** Nenhum agente cria conta, projeto ou chave sem pedido do Alan.
- **Motor de reservas real:** só `FakeBookingEngine` (determinístico, cenários `ok|slow|down|invalid|sold-out`).
- **Painel do gestor (admin-web) e widget (C10)** ainda não foram criados.

### Ambientes e hospedagem (ADR-0004 + ADR-0006)

| Ambiente | Onde | Banco / storage / cache |
|---|---|---|
| Desenvolvimento | `docker compose` local | Postgres 17, Redis 7 e S3 local (RustFS) em containers |
| Teste | GitHub (Actions, GHCR; Pages com a demo estática + MSW) | o mesmo compose no runner |
| Produção (alvo, decisão do Alan em 2026-12-08) | **Vercel** (plano gratuito): front estático + API NestJS em Vercel Functions | **PostgreSQL** gerenciado padrão (provedor a definir, via pooler em modo transação) e storage S3; cache em Redis HTTP serverless ou tabela no Postgres, a decidir |

Regras que o código precisa respeitar desde já por causa da Vercel:
- A API não guarda estado em memória entre requisições em produção: cache, sessão e fila passam por portas com adaptador externo. Os adaptadores em memória servem só para testes e dev.
- Nada de jobs longos dentro de uma requisição (ex.: otimização de modelos 3D vai para job separado).
- Banco só por SQL padrão e migrações versionadas, sem SDK ou recurso proprietário de provedor; acesso só por adaptadores em `adapters/out/`. O mesmo Postgres roda no compose e em produção.
- Configuração só por variáveis de ambiente (`DATABASE_URL`, `STORAGE_*`, `CACHE_URL`…); chaves nunca no código nem no Git.

Limites dos planos gratuitos: o Hobby da Vercel é só para uso pessoal e não comercial (resorts pagantes exigem Pro); planos gratuitos de Postgres gerenciado costumam limitar tamanho e suspender banco ocioso (conferir ao escolher o provedor).

## Arquitetura

### Backend (`apps/api`) · Clean Architecture / hexagonal em monólito modular

Módulos por bounded context em `src/modules/`: `tenancy`, `catalog`, `availability`, `booking-handoff`, `analytics`, `assets` (`billing` reservado). Cada módulo:

```
modules/<contexto>/
  domain/        entidades, value objects, regras; TS puro, *.spec.ts ao lado
  application/   casos de uso (classes puras) e ports/ (interfaces de saída)
  adapters/in/   HTTP (controllers NestJS, bodies)
  adapters/out/  implementações das portas (hoje: memory/, cache/)
  index.ts       API pública do módulo (o que o bootstrap pode usar)
```

Fora dos módulos:
- `shared/kernel/`: value objects comuns (`Money`, `DateRange`, `Occupancy`, `CalendarDate`, IDs, `LocalizedText`), sem dependência nenhuma.
- `shared/booking-engine/`: porta C7 `BookingEngineGateway`, decorador `ResilientBookingEngineGateway` (timeout + retry) e o fake (ADR-0005).
- `shared/http/`: logger JSON, contexto da requisição, Problem Details (RFC 9457).
- `shared/application/`: `Clock`, erros de aplicação.
- `seed/`: fonte única dos dados de `resort-demo` e `resort-teste` (usada pela API, pelos manifestos C5 e pelas fixtures do mock do front).
- `bootstrap/`: **composition root**, único lugar que conhece todos os módulos e liga o serviço público de um à porta de outro (`container.ts`, `create-app.ts`).

Regras impostas por `.dependency-cruiser.cjs` (`npm run lint:arch`) e por `test/architecture.spec.ts`:
- `domain` e `shared/kernel` não importam nenhum pacote npm nem API do Node; `domain` só importa o próprio domínio e o kernel.
- `application` não importa NestJS/Express/SDK, nem `adapters`, `seed`, `bootstrap`, `shared/http` ou motores concretos.
- **Módulos não importam outros módulos.** Precisa de dado de outro contexto? Declare uma porta em `application/ports/` e ligue no `bootstrap/`.
- `shared/` não importa `modules/` nem `bootstrap/`. Sem ciclos.

Detalhes do runtime (ADR-0005): TypeScript 6.0.x, NestJS 12 em **ESM** (NodeNext; imports relativos terminam em `.js`), SWC só para decorators nos testes. Casos de uso são criados por factory no container, não por DI do Nest.

Tenant: resolvido pelo slug da rota ou pelo host (nunca pelo corpo da requisição); `ResolveTenant` só devolve tenants ativos.

### Frontend · porta do 3D e camadas

- **Stack real:** Vite 8 + React 19 + TanStack Query + Three.js puro em `packages/scene`. **R3F não está em uso** (o ADR-0001 previa R3F; a porta C6 isola essa escolha).
- **A UI nunca importa `three` nem `@react-three/*`.** Só `packages/scene/src/three/` pode. Nos apps, o adaptador 3D é carregado sob demanda: `await import('@resort3d/scene/three')` (import estático é erro de lint). A UI fala com qualquer visão (planta 2D, 3D, nulo) pela interface `SceneController` de `contracts/scene/scene-controller.ts`.
- Camadas no front: `packages/domain` (regras puras) ← `packages/ui` / `packages/scene` (apresentação e adaptadores) ← `apps/guest` (composição). `api-client` só tem tipos gerados e o cliente HTTP; **nenhum tipo de API escrito à mão**.
- `apps/guest/src/app/` faz a composição (App, cliente da API, i18n, analytics, URL); `src/features/<feature>/` tem os componentes da tela (`explore`, `resort`); `src/mocks/` tem o MSW e as fixtures gravadas da API.
- Estado da busca vive na URL (`checkIn`, `checkOut`, `adults`, `childrenAges`, `category`, `room`, `compare`, `view=plan|3d|list`, `building`, `floor`, `place`, `lang`).
- Requisitos que não são polimento: celular primeiro com planta 2D como padrão e 3D sob demanda; sem WebGL cai para 2D + lista; estados do quarto não dependem só de cor; WCAG 2.2 AA; LCP da planta < 2,5 s em 4G.

## Contratos (fonte de verdade entre agentes)

Mapa completo e processo de mudança em `docs/prompts/06-contratos.md`. Contract-first: nada consome uma interface que não esteja lá.

| # | Contrato | Onde |
|---|---|---|
| C1 | Design tokens + tema do tenant (W3C + JSON Schema) | `contracts/design-tokens/` |
| C2 | Especificação de componentes e telas | `docs/design/` (`components.md`, `i18n-s1.md`) |
| C3 | API pública do hóspede (OpenAPI 3.1) | `contracts/api/guest.openapi.yaml` |
| C4 | API do painel do gestor (rascunho) | `contracts/api/admin.openapi.yaml` |
| C5 | Manifesto de cena (3D + planta 2D ↔ domínio) | `contracts/scene/scene-manifest.schema.json` + `examples/` |
| C6 | Porta `SceneController` | `contracts/scene/scene-controller.ts` |
| C7 | Porta `BookingEngineGateway` | `apps/api/src/shared/booking-engine/booking-engine.gateway.ts` |
| C8 | Runtime (env, health, logs, build) | `contracts/runtime.md` + `.env.example` |
| C9 | Eventos de analytics (sem PII) | `contracts/analytics/events.schema.json` |
| C10 | Embed do widget | `contracts/embed.md` (ainda não criado) |
| C11 | Parecer de qualidade do QA | `docs/qa/<ID-da-tarefa>.md` |

Ao mudar um contrato: atualize o arquivo do contrato, regenere o que deriva dele (`generate` do api-client, `seed:manifest`, `mocks:record`, `generate` do i18n) e rode os testes de contrato (`apps/api/test/contract/`, `packages/api-client/test/contract.test.ts`, `apps/guest/test/contract.test.ts`). Contratos C1, C3, C5, C6, C7, C8 congelam em v1.0.0 no gate da F2.

## Documentação e processo

| O quê | Onde |
|---|---|
| Plano, fases F0–F5, backlog de fatias S1–S7, RACI, riscos | `docs/plan/f0-plano.md` |
| Envelopes de tarefa da F1 | `docs/plan/f1-tarefas.md` |
| Pendências abertas para o gate da F2 (P1–P7) | `docs/plan/f2-pendencias.md` |
| ADRs (stack, monólito modular, multi-tenancy, hospedagem local/teste, runtime do back, hospedagem final Vercel + PostgreSQL) | `docs/adr/NNNN-titulo.md` |
| Prompts dos agentes (orquestrador, design, frontend, backend, devops, QA) | `docs/prompts/` (`00` = contexto compartilhado, `06` = contratos) |
| Estratégia de testes e o que só roda no CI | `docs/qa/estrategia.md` |
| Pareceres do QA / revisões do orquestrador | `docs/qa/`, `docs/review/` |

Fluxo: agente entrega → QA emite parecer (C11) → Orquestrador revisa e integra. Toda decisão relevante entre agentes vira um ADR curto (contexto, opções, decisão, consequências). Parâmetros marcados `A_DEFINIR` ou `[A_PREENCHER]` são do Alan: trabalhe contra a abstração e registre a suposição.

## Modelos dos agentes (decisão do Alan, 2026-12-09)

O orquestrador da construção usa **Sonnet** (confirmado pelo Alan em 2026-12-09; Opus fica só no chat do projeto). Os agentes executores usam **só Haiku ou Sonnet, nunca Opus**. O orquestrador escolhe o modelo a cada delegação e o passa explicitamente (parâmetro `model`), sem depender de herança.

| Modelo | Quando |
|---|---|
| Sonnet | código, testes, QA, contratos, decisões de arquitetura, depuração (padrão de Design, Frontend, Backend, DevOps e QA; QA e Backend sempre) |
| Haiku | pesquisas rápidas, resumos, documentação simples, formatação e tarefas mecânicas |

## Convenções

- **Idioma:** código, identificadores e comentários em inglês; UI, documentação, ADRs e mensagens de commit em português.
- **SOLID e Clean Architecture:** dependências apontam para dentro; o domínio não conhece framework, banco, motor de reservas nem Three. Abstração só onde há variação real prevista (motor de reservas, tema, motor 3D). KISS/YAGNI no resto.
- **DRY de conhecimento:** uma regra mora em um lugar; o seed é a fonte única de dados de exemplo; contratos são a fonte única de tipos.
- **TypeScript estrito** (`noUncheckedIndexedAccess`, `verbatimModuleSyntax`); `import type` inline obrigatório; sem `console.log` (só `warn`/`error`) fora de testes e scripts.
- **Testes fazem parte do pronto:** domínio do back com `*.spec.ts` ao lado do código e testes de integração/contrato em `apps/api/test/`; pacotes do front com `test/*.test.ts(x)`. Cobertura mínima de 80 % no domínio do back.
- **Arquivos gerados não se editam à mão:** `packages/api-client/src/generated/`, `packages/i18n/src/messages.gen.ts`, `contracts/scene/examples/*.manifest.json`, `apps/guest/src/mocks/fixtures/*.json`, `public/mockServiceWorker.js`.
- **Commits:** prefixo com a fase/tarefa (`F1-BE: ...`, `F2: ...`). Finais de linha LF (`.gitattributes`).
- Pastas geradas e ignoradas: `dist/`, `dist-api/`, `coverage/`, `bundle-report.json`, `spike-report/`, `test-results/`.
- `.npmrc`: npm 11 bloqueia install scripts; só `@swc/core` e `esbuild` estão liberados. Adicionar dependência com install script exige incluí-la em `allow-scripts`.
