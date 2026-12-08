# Parecer QA · F1-BE

### Parecer QA F1-BE · ciclo 1
- Resultado: **APROVADO COM RESSALVAS**
- Data: 2026-12-07 · Relatório analisado: relatório de entrega F1-BE do Agente de Backend (resumo repassado pelo Orquestrador: entregáveis C3 0.1.0, C4 rascunho, C5, C9, `apps/api`, porta C7, pendências declaradas e comandos de reprodução)
- Escopo verificado: os 7 critérios de aceite e as saídas esperadas do envelope F1-BE (`docs/plan/f1-tarefas.md`); C3 `contracts/api/guest.openapi.yaml` 0.1.0; C4 `contracts/api/admin.openapi.yaml` 0.1.0-draft (só lint); C5 `contracts/scene/scene-manifest.schema.json` 0.1.0 + `examples/resort-demo.manifest.json` e `resort-teste.manifest.json`; C7 `apps/api/src/shared/booking-engine/` (ADR-0005); C9 `contracts/analytics/events.schema.json` 0.1.0 + exemplos; checklists 5.1 e 5.4 da estratégia; pedidos da seção 4.1/11 (dados de teste e `FakeBookingEngine`).
- Ambiente: local, Windows, sem Docker e sem CI; Node v26.13.0; API compilada (`npm run build -w apps/api`) e rodando com `node dist/main.js` em três configurações (ver Evidências) · commit `9514b18` (`main`; conteúdo do Backend em `999b5a1`). Árvore de `apps/api/` e `contracts/` sem alterações locais antes e depois da verificação (`git status --short -- apps/api contracts` vazio). `package-lock.json` modificado e `packages/` não rastreado no momento são do Frontend, rodando em paralelo, e não fazem parte desta entrega.
- Evidências (todas reproduzíveis a partir de `app/`):
  - `npm test -w apps/api` → **12 arquivos, 140 testes, 140 passaram**; cobertura (escopo do runner: `src/modules/*/domain/**` + `src/shared/kernel/**`): Statements 99,83% (602/603), Branches 99,43% (350/352), Functions 100%, Lines 100%. Rodado duas vezes (antes e depois da quebra proposital), mesmo resultado.
  - `npm run lint -w apps/api` → ESLint sem erro; Redocly "Your API descriptions are valid" (C3 e C4; 2 itens ignorados de propósito: falta de 4xx em `/health/live` e `/health/ready`); dependency-cruiser "no dependency violations found (92 modules, 238 dependencies cruised)". Exit 0.
  - `npm run typecheck -w apps/api` → exit 0. `npm run seed:manifest:check -w apps/api` → exit 0 (silencioso quando ok).
  - API no ar, exercitada com `curl` (respostas guardadas em `C:\Users\aland\AppData\Local\Temp\claude\s\821157370743\scratchpad\*.json`, log em `...\scratchpad\api.log`):
    - Instância A `PORT=3099 FAKE_ENGINE_SCENARIOS=enabled LOG_LEVEL=debug`: todos os cenários DS-01…DS-10 e casos de borda.
    - Instância B `PORT=3098` (padrões): cabeçalho `X-Fake-Engine-Scenario` ignorado.
    - Instância C `PORT=3097 FAKE_ENGINE_FAILURE_RATE=0.7 AVAILABILITY_CACHE_TTL_SECONDS=0 BOOKING_ENGINE_RETRIES=0`: fallback `stale`.
  - Validação independente contra os contratos (não usa `test/helpers` do Backend): `C:\Users\aland\AppData\Local\Temp\claude\s\821157370743\scratchpad\validate.mjs` (Ajv 2020 + ajv-formats, OpenAPI lido com `yaml`, `$ref` externos para C1/C5/C9 resolvidos). Uso: `node validate.mjs <caminho de app> <pasta das respostas>` → **37 validações OK, 0 falha** (ver tabela "Contrato").
  - UUID v5 do seed conferido com a implementação de referência do Python (`uuid.uuid5`): `resort-demo:resort` → `1b5f6371-b226-5c6c-9817-a731ca1f34db`, `resort-demo:category:standard-jardim` → `ec615599-4d80-5f8f-b384-d01d466bf09f`, iguais aos servidos pela API.
- Quebra proposital (suítes novas):
  1. Inseridos `import { Injectable } from '@nestjs/common'` e um uso em `apps/api/src/modules/availability/domain/stay-search.ts` → `npx vitest run test/architecture.spec.ts`: **1 falhou** ("the API source has no violations…", violação `domain-no-framework`); `npm run lint:arch`: exit 2. Revertido (cópia de segurança restaurada; `git diff` vazio).
  2. Inseridos `import 'node:crypto'` e import de `modules/catalog/domain/room.js` em `apps/api/src/shared/kernel/money.ts` → depcruise: 5 erros (`domain-no-framework`, `kernel-self-contained` ×2, `shared-not-modules`, `no-circular`). Revertido; suíte completa verde de novo (140/140) e lint:arch limpo.
  3. O próprio teste de arquitetura tem controle negativo (`.arch-probe`) que confirma `domain-no-framework`, `domain-only-kernel`, `no-cross-module`, `application-not-adapters` e `no-circular`.
- Checklist: Backend (5.4) · itens ok 5 · parcial 1 (logs sem PII: ok localmente, varredura de logs do e2e só CI) · não verificados 2 (isolamento C4 com Postgres/RLS; p95 com k6 — ambos só CI). Do 5.1: CI não existe (não verificado); sem `.only`/`.skip`/`xit`/`todo` em `apps/api` (grep); commit só toca `apps/api/`, `contracts/{api,scene,analytics}/` e `docs/adr/0005` (posse do Backend).

#### Critérios de aceite
| # | Critério | Resultado | Evidência |
|---|---|---|---|
| 1 | `npm test -w apps/api` verde | ok | 140/140, 12 arquivos, 2,5 s |
| 2 | Domínio sem import de framework (dependency-cruiser) | ok | Regras `domain-no-framework` (inclui `core`/`node:`), `domain-only-kernel`, `kernel-self-contained`, `application-no-framework`, `no-cross-module`; `grep` em `src/modules/*/domain` e `src/shared/kernel`: só imports relativos (e `vitest` nos `.spec.ts`, excluídos da regra). Quebras propositais 1 e 2 detectadas |
| 3 | Cobertura do domínio ≥ 80% | ok | 99,83% statements / 99,43% branches, limiar 80% configurado no runner (falha abaixo). Medição extra do QA incluindo `application/**` (estratégia 6.4): 98,27% / 97,43% no agregado |
| 4 | OpenAPI valida (lint) e respostas dos endpoints implementados validam contra ele em teste | ok | Redocly sem erro; testes do Backend com Ajv; validação independente do QA: 16 respostas 200 de `availability-search`, 2 `PublicResort`, 2 manifestos, 13 Problem Details (400, 404, 502, 503, 504), `Health` — todas OK |
| 5 | Manifesto de exemplo valida contra C5 | ok | `resort-demo.manifest.json` (120 quartos, 120 `roomId` únicos, `ROOM_<n>` e `room-<n>` corretos em todos) e `resort-teste.manifest.json` validam; o manifesto servido pela API é byte a byte igual ao exemplo; `seed:manifest:check` exit 0 |
| 6 | Invariantes testadas (datas, idades 0–17, quarto sem nó) | ok | Testes de domínio (`kernel.spec.ts`, `availability-domain.spec.ts`, `catalog-domain.spec.ts`: `ROOM_NODE_MISMATCH`, quarto rascunho sem vínculo de cena bloqueia publicação; `exact-room-policy.spec.ts`: quarto exato sem política). Na API: idade 18, −1 e 4,5 → 400 `CHILD_AGE_OUT_OF_RANGE` com `pointer` `/occupancy/childrenAges/0`; 0 e 17 aceitos; check-out = ou < check-in → 400; check-in passado → 400 `CHECKIN_IN_PAST`; 2027-02-30 → 400 `DATE_INVALID`; `07/01/2027` → 400; 54 noites → 400 `STAY_TOO_LONG`; 0 adultos → 400; 6 adultos + 4 crianças → 200 com todas as categorias `occupancy-exceeded`, preço `null` |
| 7 | Fake nunca inventa preço quando falha | ok | Ver "Motor de reservas" abaixo: `down` 503, `slow` 504, `invalid` 502, todos sem nenhum campo `amount`; corrupção de uma só tarifa derruba a resposta inteira (sem preço parcial); fallback só com `stale: true` e `quotedAt` original |

Saídas esperadas do envelope:
| Saída | Resultado | Evidência |
|---|---|---|
| C3 OpenAPI 3.1 com exemplos e Problem Details | ok | 0.1.0; exemplos `PublicResortDemo`, `StaySearchFamily`, `AvailabilitySearchResultFamily` validam contra seus schemas; rotas futuras marcadas `x-implementation-status: planned` (4) |
| C4 rascunho | ok | `0.1.0-draft`, lint sem erro; prevê 404 (não 403) para recurso de outro tenant e `tenantId` só do token/host |
| C5 schema + manifesto de 120 quartos | ok | critério 5 |
| C9 schema | ok | `batch.valid.json` aceito; `batch.invalid-pii.json` (`email`, `guestName`) rejeitado; `additionalProperties: false` |
| Módulos `tenancy, catalog, availability, booking-handoff, analytics, assets` com domain/application/adapters | ok | Estrutura conferida; ligação só em `src/bootstrap/` |
| Value objects `Money`, `DateRange`, `Occupancy`… | ok | `src/shared/kernel/` |
| Porta C7 + `FakeBookingEngine` com latência e falhas | ok | `booking-engine.gateway.ts`, `ResilientBookingEngineGateway` (timeout 3 s, 1 retry só em `unavailable`), fake com cenários |
| Seed como fonte única | ok | `src/seed/`; manifestos gerados dele |
| `GET /v1/resorts/{slug}`, `GET …/scene-manifest`, `POST …/availability-search` em memória | ok | Ver "Endpoints" |
| `/health/live` e `/health/ready` | ok | 200 `{"status":"ok"}` e 200 com `checks.catalog` e `checks.booking-engine` |

Endpoints (instância A):
| Caso | Resultado |
|---|---|
| `GET /v1/resorts/resort-demo` com `Accept-Language: es` | 200, textos em espanhol, `Content-Language: es`, `Vary: Accept-Language`, valida `PublicResort` |
| `GET /v1/resorts/nao-existe`, `RESORT-DEMO`, slug com `%2F..%2F`, slug de 3000 caracteres | 404 Problem Details |
| `GET …/scene-manifest` | 200, `ETag: "8de4a9e58286a304"`, `Cache-Control: public, max-age=300`; `If-None-Match` com o ETag → 304 sem corpo; `W/"…"` e `*` → 304 (comparação fraca correta para GET) |
| DS-01 (2027-01-07 a 01-11, 2 adultos) | 200, 6 categorias com preço por noite e total; 33 quartos livres de 120 |
| DS-02 (`[4, 9]`) | 200, Família Conjugado oferecida; Standard Jardim `occupancy-exceeded` (máx. 1 criança) |
| DS-03 (`[0, 17]`) | 200 |
| DS-07 (acessível + andar 1) | 6 quartos atendem (A/B/C-101 e 102), só da categoria Acessível Térreo |
| DS-08 (pet + vista lago) | 2 quartos (A-409, A-410), 1 livre |
| DS-09 (`sold-out`) | 200, todas as categorias `available: false`, `unavailableReason: sold-out`, `fromNightly: null`, 0 quartos livres |
| Corpo com `tenantId`, campo desconhecido, tipo errado, JSON quebrado, lista no lugar de objeto, sem corpo, `text/plain` | 400 Problem Details com `errors[].pointer` |
| Filtros inválidos (`near` desconhecido, vista `mar`, `categoryIds` não uuid, `priceRange` invertido) | 400 |
| Corpo de 1,38 MB | 413 Problem Details (ver D03) |

Motor de reservas (instância A com `X-Fake-Engine-Scenario`; mesma busca de DS-01):
| Cenário | Status | Tempo | Corpo |
|---|---|---|---|
| `ok` | 200 | 0,09 s | preços |
| `slow` | 504 `booking-engine-timeout` | 3,01 s (timeout de 3 s antes dos 5 s do fake) | sem preço |
| `down` | 503 `booking-engine-unavailable` | 0,28 s (1 nova tentativa) | sem preço |
| `fora-do-ar` (alias) | 503 | 0,28 s | sem preço |
| `invalid` | 502 `booking-engine-invalid-response` | 0,09 s | sem preço |
| `sold-out` | 200 | 0,09 s | preços `null` |
| `bogus` | 400 | 0,002 s | — |
| Instância B (cenários desligados), `down`/`slow`/`invalid`/`sold-out`/`bogus` | 200 | ≤ 0,11 s | cabeçalho ignorado; nenhum `fakeScenario` no log |
| Instância C, 1ª busca ok e motor falhando depois | 200 `stale: true`, `quotedAt` da cotação original | — | último preço do motor, marcado |
| Instância C, motor falha sem cache | 503 | — | sem preço |
| Instância C, 30 buscas seguidas | 10 `stale: false`, 20 `stale: true` (coerente com 70% de falha) | — | — |

Isolamento entre tenants (API do hóspede, em memória):
| Caso | Resultado |
|---|---|
| `resort-teste` repete números do `resort-demo` | ok: A-101…A-110 nos dois; categoria "Standard Jardim" nos dois com IDs diferentes (`6b007804…` × `ec615599…`); 0 `roomId` em comum |
| Busca no `resort-teste` com `categoryIds` de categoria do `resort-demo` | 200, nenhum quarto atende, nenhum ID do `resort-demo` na resposta |
| `tenantId` do demo em query no `resort-teste` | ignorado (resposta só do `resort-teste`); `tenantId` no corpo → 400 |
| `Host: resort-teste.localhost` pedindo `/v1/resorts/resort-demo` | 200 com dados do demo. Não é defeito: o C3 declara que o tenant vem do `slug` (host "no futuro") e os dados são públicos. Vira caso obrigatório quando a resolução por host entrar |
| Painel (C4) com Postgres + RLS | **não verificado** (só CI; fora do escopo F1) |

Contrato (validação independente do QA):
| Alvo | Resultado |
|---|---|
| 16 respostas `AvailabilitySearchResult` (DS-01/02/03/06/07/08, filtros, `ok`, `sold-out`, `resort-teste`, isolamento) | OK |
| `PublicResort` demo e teste; manifestos servidos (C5); `Health` | OK |
| 13 Problem Details (400 ×8, 404, 502, 503, 504, 400 de cenário) | OK |
| Exemplos C5, C9 válido; C9 com PII rejeitado; 3 exemplos inline do C3 | OK |
| Schema `StaySearch` recusa idade 18, −1, 4,5, `tenantId`, 0 e 11 adultos, 7 crianças, data `07/01/2027`, vista `mar` | OK (contrato e servidor concordam: todos 400 na API) |

Preço determinístico (pedido 4.1-6): cálculo manual pela fórmula publicada confere para Standard Jardim DS-01 (noites 79.400 + 95.200 + 95.200 + 79.400 = 349.200; meia pensão +18.000/noite = 421.200) e para Luxo, Família e Acessível. Diverge em R$ 1,00 por noite para Superior Piscina e Suíte Master em dias úteis de janeiro, julho e dezembro (D01).

Logs (instância A, 83 linhas): JSON por linha com `time`, `level`, `service`, `message`, `traceId`, `tenantId` (quando resolvido), sem corpo nem query string. Requisição com `?email=…&cpf=…`, `Authorization: Bearer …`, `Cookie`, `guestName` e `email` no corpo: **nenhum desses valores no log**. `traceparent` válido vira `traceId`; `X-Request-Id: <script>` é descartado e um id novo é gerado. Achado menor: o `path` bruto é registrado (D02).

#### Defeitos
| ID | Severidade | Título | Status |
|---|---|---|---|
| F1-BE-D01 | S3 | Preço do motor fake calculado em ponto flutuante: diverge em R$ 1,00 da fórmula publicada | aberto (backlog) |
| F1-BE-D02 | S4 | Log de acesso grava o caminho bruto da URL (slug arbitrário, sem limite de tamanho) | aberto (registrado) |
| F1-BE-D03 | S4 | Problem Details: 413 com título em inglês minúsculo e títulos não seguem `Accept-Language` | aberto (registrado) |
| F1-BE-D04 | S4 | Mensagem de validação "Vista inválido" (concordância de gênero) | aberto (registrado) |

#### Métricas
| Meta | Perfil | Medido | Limiar | Baseline | Situação |
|---|---|---|---|---|---|
| Cobertura do domínio (linhas / ramos) | L, escopo do runner | 100% / 99,43% | ≥ 80% / ≥ 80% | — | ok |
| Cobertura domínio + application (estratégia 6.4) | L, medição do QA | 98,55% / 97,43% (agregado); `analytics/application` 22% de linhas | ≥ 80% agregado | — | ok (ver ressalva 3) |
| Testes | L | 140/140 | 100% verde | — | ok |
| Violações de arquitetura | L | 0 (92 módulos, 238 dependências) | 0 | — | ok |
| Busca de disponibilidade p95 | L, indicativo: 40 buscas sem cache, fake com 80 ms, máquina local | p50 83 ms, p95 96 ms | < 800 ms (k6, 20 req/s, latência 300 ms, CI) | — | **não verificado** (oficial só CI) |
| Tempo até erro com motor lento | L | 3,01 s (504) | timeout configurado 3 s | — | ok |

- Ressalvas e itens para o backlog:
  1. D01 a corrigir antes de o QA escrever os oráculos de preço do e2e (S1-FE/S1-QA).
  2. Não verificados por falta de CI/Docker (escalar ao Orquestrador, estratégia seção 7): isolamento C4 com Postgres 17 + RLS, p95 com k6, varredura de logs do e2e, CI verde no commit.
  3. O limiar de cobertura do runner cobre só `domain/**` + `shared/kernel/**`; a estratégia 6.4 inclui `application/**`. Hoje o agregado passa (98%), mas `analytics/application` (sem endpoint ainda) tem 22%. Pedido ao Backend: incluir `src/modules/*/application/**` no `coverage.include` quando `POST /v1/events` entrar.
  4. `docs/prompts/06-contratos.md` (C7) ainda mostra `capabilities()` sem `resort` e o local antigo `src/modules/booking/application/ports`; o ADR-0005 diz que o C7 passa a v0.1.0 com `capabilities(resort)` em `src/shared/booking-engine/`. Atualização do documento é do Orquestrador.
  5. 503 do motor sem `Retry-After`; o Frontend vai precisar decidir quando tentar de novo sozinho (sugestão para S1).
  6. `seed:manifest:check` não imprime nada quando está tudo certo; uma linha "ok" ajuda a ler o log do CI.
  7. Pendências declaradas pelo Backend e aceitas para F1: circuit breaker, rate limit, Postgres + RLS, Redis, OpenTelemetry, mock server; usuários do painel por tenant (pedido 4.1-4) só com o C4 (S5).
- Riscos de qualidade observados:
  - O cache em memória serve preço `stale` por até 30 min (`AVAILABILITY_CACHE_STALE_SECONDS=1800`). Está marcado e dentro do contrato, mas o Frontend precisa mostrar a indicação; sem isso, vira "preço de cache vencido sem indicação". Caso obrigatório no e2e de S1.
  - Com 40% de ocupação simulada, o `resort-teste` fica esgotado em buscas de 4 noites com frequência (ex.: 2027-01-07 a 01-11). Os cenários do QA no `resort-teste` devem usar estadias de 1 a 2 noites ou datas conferidas antes.
  - O teste de arquitetura escreve `apps/api/.arch-probe/` durante a execução e apaga no fim; rodar a suíte em paralelo com outra cópia dela pode colidir. Baixo risco.
- Próximo passo: encaminhado ao Orquestrador. Reteste de D01 quando corrigido; D02–D04 no backlog.

#### F1-BE-D01 · Preço do motor fake calculado em ponto flutuante: diverge em R$ 1,00 da fórmula publicada · S3
- Ambiente/projeto: local, API em memória, commit `9514b18`
- Passos: 1. `POST /v1/resorts/resort-demo/availability-search` com `{"checkIn":"2027-01-07","checkOut":"2027-01-11","occupancy":{"adults":2}}`. 2. Ver a categoria Superior Piscina (`f1aae077…`), regime `breakfast`. 3. Calcular pela fórmula publicada em `apps/api/README.md` e `fake-pricing.ts`: `round100(89000 × 1,15)` para a noite de quinta-feira 2027-01-07.
- Esperado: 89.000 × 1,15 = 102.350 → `round100` = **102.400** (total da estadia 450.300).
- Obtido: `nightlyFrom.amount = 102300`, total 450.200. Em JavaScript `89000 * 1.15 = 102349.99999999999`, e `Math.round` arredonda para baixo. O mesmo acontece com Suíte Master (`219000 × 1,15 = 251849.99999999997` → 251.800 em vez de 251.900). As outras 4 categorias do demo não caem na borda de ,5.
- Evidência: `C:\Users\aland\AppData\Local\Temp\claude\s\821157370743\scratchpad\ds01.json`; `node -e "console.log(89000*1.15, Math.round(89000*1.15/100)*100)"` → `102349.99999999999 102300`.
- Contrato ou critério violado: pedido 4.1-6 da estratégia ("preços determinísticos… para o teste calcular o total esperado sem chamar o fake"). O preço é determinístico, mas um oráculo que siga a fórmula publicada falha em 2 de 6 categorias nos meses de alta. Sugestão: calcular em inteiros (fatores em pontos-base, ex.: `Math.round(base * 115 / 10000) * 100`) ou documentar o arredondamento exato. Não afeta preço real (o motor real é a fonte); por isso S3 e não S1.

#### F1-BE-D02 · Log de acesso grava o caminho bruto da URL · S4
- Ambiente/projeto: local, instância A, commit `9514b18`
- Passos: 1. `POST /v1/resorts/maria.silva@example.test/availability-search`. 2. Ver `api.log`.
- Esperado: o log identifica a rota sem copiar texto livre do usuário (ex.: modelo `/v1/resorts/:slug/availability-search` e o `slug` só quando resolvido para um tenant), com tamanho limitado.
- Obtido: `"path":"/v1/resorts/maria.silva@example.test/availability-search"`; um slug de 3000 caracteres também vai inteiro para o log (e para o `detail` do 404).
- Evidência: `C:\Users\aland\AppData\Local\Temp\claude\s\821157370743\scratchpad\api.log`, linha 80.
- Contrato ou critério violado: estratégia 6.5 (logs sem dados pessoais). A API não gera o dado; só repete o que alguém digitou na URL. Por isso S4.

#### F1-BE-D03 · Problem Details: 413 com título em inglês e títulos não seguem `Accept-Language` · S4
- Ambiente/projeto: local, instância A, commit `9514b18`
- Passos: 1. Enviar corpo JSON de 1,38 MB para `availability-search`. 2. Enviar `GET /v1/resorts/nao-existe` com `Accept-Language: es`.
- Esperado: título em português consistente com os demais (ex.: "Corpo da requisição grande demais") e textos de erro no idioma pedido, já que o C3 diz que `Accept-Language` controla os textos.
- Obtido: `{"type":"urn:resort3d:problem:http-413","title":"request entity too large","status":413,…}`; 404 em espanhol volta com `title` e `detail` em português.
- Evidência: respostas acima (comandos no parecer).
- Contrato ou critério violado: C3 (regra de `Accept-Language`); o 413 cai no `default` do OpenAPI e valida, então não quebra contrato. Polimento.

#### F1-BE-D04 · Mensagem "Vista inválido" · S4
- Ambiente/projeto: local, instância A, commit `9514b18`
- Passos: 1. Busca com `"filters":{"views":["mar"]}`.
- Esperado: "Vista inválida: \"mar\". …"
- Obtido: `"detail":"Vista inválido: \"mar\". Use: lake, pool, garden, forest."` (mensagem genérica de `src/shared/kernel/enums.ts`, que monta `${label} inválido`).
- Evidência: `C:\Users\aland\AppData\Local\Temp\claude\s\821157370743\scratchpad\viewbad.json`.
- Contrato ou critério violado: nenhum; texto que o Frontend pode exibir.
