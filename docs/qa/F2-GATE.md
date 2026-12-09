# Parecer QA · F2-GATE (contratos v1.0.0)

### Parecer QA F2-GATE · ciclo 1
- Resultado: **APROVADO COM RESSALVAS** (nenhum defeito S1 ou S2)
- Data: 2026-12-09 · Relatórios analisados: commits `1193782`, `ff1fb9a`, `debb97e`, `b7fbb9c`, `e60d193`, `71129f9` e `docs/plan/f2-pendencias.md`
- Escopo verificado: gate da F2 (`01-orquestrador.md`); C1, C2 (S1), C3, C5, C6, C7, C8 em 1.0.0; pendências P1–P7
- Ambiente: local Windows (sem Docker nesta rodada: `vite preview` + MSW e API em memória), CI GitHub [run 48217891794](https://github.com/AlanLee1/hospedagem3d/actions/runs/48217891794) e demo no Pages · commit `71129f9`
- Quebras propositais: 14, todas revertidas (`git status` limpo depois de cada uma). 13 falharam em pelo menos um comando; 1 passou sem alerta (Q14, vira F2-GATE-D02). Q07 (mudança só de valor de token) não é quebra de contrato e passou, como esperado
- Checklist: 5.0–5.5 no que se aplica a contratos · não verificados: compose local (coberto pelo CI), p95 da busca (F2-GATE-D07), aparelho físico (não é do escopo do gate)

#### Critérios de aceite

| # | Critério | Resultado | Evidência |
|---|---|---|---|
| 1 | Contratos versionados em 1.0.0 | ok | Cabeçalhos dos arquivos em `contracts/` e `booking-engine.gateway.ts`; `06-contratos.md` |
| 2 | Exemplos válidos e inválidos testáveis | ok com ressalva | C3 e C5 por arquivos de conformidade; C7 por exemplos de tipo e de resposta do motor; C6 por `port-contract.test.ts`; C8 por `runtime-contract.test.mjs`; C1 por `contrast.py check`. Lacunas em D03 e D05 |
| 3 | Testes de contrato nos dois lados e no CI | ok com ressalva | Job `verify` roda `lint`, `typecheck`, `npm test` e `contracts:check`. Ver tabela de quebras; lacunas em D02 e D06 |
| 4 | Revisão cruzada: consumidor consegue usar | ok com ressalva | `typecheck`, testes e e2e verdes sobre os tipos gerados e as portas. Aprovação escrita só do C2 (D04). `plan2d.url` não é utilizável (D01) |
| 5 | Nenhum item "em aberto" sem dono | ok | Itens abaixo têm dono sugerido |
| 6 | P1–P7 | ok | Tabela própria |
| 7 | Regressão | ok | Tabela de métricas |
| 8 | CI do commit e demo | ok | 11 jobs verdes; demo conferida |

#### Quebras propositais

| ID | Contrato | Quebra | `test` | `typecheck` | `contracts:check` | Pegou |
|---|---|---|---|---|---|---|
| Q01 | C3 | renomear `matchingRooms` | falha | ok | falha | sim |
| Q02 | C3 | renomear o opcional `BoardOffer.nightlyAverage` | falha (API e guest) | ok | falha | sim |
| Q03 | C3 | novo obrigatório em `PublicResort` | falha (API e guest) | ok | ok | sim |
| Q04 | C5 | renomear `plan2dShapeId` no schema | falha | ok | falha | sim |
| Q05 | C1 | renomear `brand.accent` no schema do tema | falha | ok | falha | sim |
| Q06 | C1 | campo extra no tema válido | falha | ok | falha | sim |
| Q07 | C1 | mudar o valor de `color.3d.selected.fill` | ok | ok | ok | não se aplica (valor importado do contrato, sem cópia) |
| Q08 | C6 | método novo na porta | ok | falha (3 implementações e UI) | ok | sim |
| Q09 | C7 | flag e método novos na porta | ok | falha (fake, resiliente, testes) | ok | sim |
| Q10 | C8 | variável nova só no `.env.example` | ok | ok | falha | sim |
| Q11 | C8 | API lê variável fora do contrato | ok | ok | falha | sim |
| Q12 | C2 | texto `floor.ground` só no `i18n-s1.md` | falha | ok | falha | sim |
| Q13 | C1 | renomear `color.3d.compared` nos tokens | ok | ok | falha (`contrast.py`) | sim |
| Q14 | C1 | renomear o grupo `space` nos tokens | ok | ok | ok | **não** (D02) |

#### Pendências P1–P7

| # | Resultado | Evidência |
|---|---|---|
| P1 térreo = 0 | ok | Schema e manifestos com `level` 0; filtro `floors` com mínimo 0; `GROUND_LEVEL = 0`; i18n nos 3 idiomas; demo mostra "Térreo"/"T" (pt-BR), "Ground floor"/"G" e "Floor 1" (en) |
| P2 moeda es/en | ok | `i18n-s1.md` com `1234 R$` em es; `currencyDisplay: 'narrowSymbol'` em `packages/i18n/src/format.ts` |
| P3 preço sem ponto flutuante | ok | `fake-pricing.ts` só com inteiros e arredondamento publicado; C7 recusa preço fracionário, ausente, negativo ou com soma divergente. Fecha F1-BE-D01 |
| P4 logo | ok | `/assets/<slug>/logo.svg` relativo; `resolveAssetUrl` respeita o base path; 200 `image/svg+xml` no Pages. Fecha F1-FE-D05 e F1-OPS-P04 |
| P5 `capabilities(resort)` | ok | C7 e `06-contratos.md` |
| P6 cobertura de `application/**` | ok | `apps/api/vitest.config.ts`: domínio, application e kernel com limiar 80; medido 99,81% de linhas e 98,46% de ramos |
| P7 backlog do Design | ok | D01 e D03 corrigidos; D02 registrado como divergência do canvas (`mudancas-v0.md` C8/C9; vale o C2); D04 adiado para S2/S3 com dono; D06 e D07 tratados em `mudancas-v0.md` parte D |

F1-OPS-D09 (RustFS nos ADRs e prompts) já constava como corrigido.

#### Defeitos

| ID | Severidade | Título | Dono sugerido | Status |
|---|---|---|---|---|
| F2-GATE-D01 | S3 | C5: `plan2d.url` dos manifestos publicados aponta para SVG que não existe | Backend + Frontend | aberto |
| F2-GATE-D02 | S3 | C1: renomear token consumido só por `var()` não é detectado | Frontend | aberto |
| F2-GATE-D03 | S3 | C3: operações `planned` congeladas sem exemplos; `RoomDetail` aceita campo desconhecido | Backend | aberto |
| F2-GATE-D04 | S3 | Falta o registro da aprovação cruzada de C3, C5, C6, C7 e C8 | Orquestrador | aberto |
| F2-GATE-D05 | S4 | C1 sem arquivo de exemplo de tema inválido pelo schema | Design | registrado |
| F2-GATE-D06 | S4 | Exemplos inválidos do C5 só rodam no produtor | Frontend | registrado |
| F2-GATE-D07 | S3 | `tests/e2e/load/availability.js` não existe; job `k6` fica verde sem medir o p95 | QA | aberto |
| F1-OPS-D10 | S4 | Deep link no Pages responde HTTP 404 com o HTML do app | DevOps | continua |
| F1-FE-D08 | S4 | Nome acessível do quarto repete número e preço | Design + Frontend | continua |

#### F2-GATE-D01 · `plan2d.url` aponta para arquivo inexistente · S3
- Ambiente: demo Pages e repositório, commit `71129f9`.
- Passos: 1. Abrir `contracts/scene/examples/resort-demo.manifest.json`, `buildings[0].floors[0].plan2d.url` = `/assets/resort-demo/plans/a-f1.svg`. 2. `curl https://alanlee1.github.io/hospedagem3d/assets/resort-demo/plans/a-f1.svg`.
- Esperado: SVG com `id` em cada forma de quarto (convenção do C5).
- Obtido: 404. Nenhum `a-f1.svg` no repositório; nenhum código do front lê `plan2d.url` (a planta é desenhada a partir do manifesto).
- Contrato violado: C5. Decidir antes de S5: gerar e servir os SVGs, ou tornar o campo opcional (pedido de mudança).

#### F2-GATE-D02 · Renomear token usado em CSS passa despercebido · S3
- Passos: em `base.tokens.json`, trocar a chave `"space":` por `"spacing":`; rodar `npm test`, `npm run typecheck`, `npm run contracts:check`.
- Esperado: alguma verificação falha, porque o CSS usa `var(--space-*)`.
- Obtido: os três saem 0; o layout perderia os espaçamentos em silêncio.
- Contrato: C1. Sugestão: teste que confere se todo `var(--…)` do CSS existe em `baseTokenVariables()` ou é declarado localmente.

#### F2-GATE-D03 · Rotas planejadas sem exemplos · S3
- `GET /v1/resorts/{slug}/rooms/{roomId}` e `POST …/handoff` fazem parte do C3 1.0.0, mas não há exemplo válido ou inválido de `RoomDetail`, `HandoffRequest` ou `CheckoutLink` em `contracts/api/examples/guest/`, nem teste de produtor (respondem só em S3/S4). `RoomDetail` não tem `additionalProperties: false`, diferente dos demais objetos de resposta. Resolver antes de iniciar S3.

#### F2-GATE-D04 · Aprovação cruzada sem registro · S3
- Só existe `docs/design/revisao-frontend.md` (C2). O gate pede que cada consumidor aprove o contrato que consome. A usabilidade foi conferida pelo QA por execução, o que não substitui o aceite do consumidor.

#### Métricas

| Meta | Perfil | Medido | Limiar | Situação |
|---|---|---|---|---|
| Testes de unidade e contrato | local | 294 passam, 1 pulado (carga da `Three` sem WebGL no jsdom, coberta pelo e2e) | 0 falha | ok |
| C8 e gate do audit (`test:infra`) | local | 15/15 | 0 falha | ok |
| `lint`, `typecheck`, `build`, `contracts:check` | local | saída 0 | 0 erro | ok |
| E2E S1 | local, `vite preview` + MSW, 3 projetos | 13 passam, 2 pulados (guarda sem WebGL nos perfis com WebGL) | 0 falha | ok |
| E2E S1 | CI, compose | 13 passam, 2 pulados | 0 falha | ok |
| Cobertura domínio + application (API) | local | linhas 99,81%, ramos 98,46% | ≥ 80% | ok |
| Cobertura `packages/domain` | local | linhas 100%, ramos 95,26% | ≥ 80% | ok |
| JS inicial (demo) | `bundle:check` | 109,9 KB gzip (caminho crítico com worker MSW: 272,6 KB, só na demo) | < 200 KB | ok |
| p95 da busca | CI | não medido | < 800 ms | não verificado (D07) |

A primeira execução local de `lint` abortou com `0xC000026B` (esgotamento de recursos do Windows); a repetição saiu 0. Não é defeito do projeto.

#### CI e demo
- Run 48217891794 (`main`, `71129f9`): `verify`, gitleaks, CodeQL, imagens + Trivy, e2e no compose, teste de reinício, Lighthouse, k6 (carga pulada), GHCR e Pages verdes.
- Demo <https://alanlee1.github.io/hospedagem3d/>: planta 2D com térreo e andares; logo carregado; lista com preço por noite e total; 3D carrega `resort.glb` e o foco em "Parque aquático" move a câmera e vai para a URL; anel de foco visível (3 px `#1D8397`) em visão, andar, link e quarto. Deep links respondem 404 de HTTP (F1-OPS-D10).
- Fora da `main`: o PR do Dependabot para PostgreSQL 18 está com CI vermelho; não integrar sem tratar (o contrato e a produção prevista são PostgreSQL 17).

- Ressalvas e itens para o backlog: D01–D07, com D01 e D03 antes das fatias que os usam (S5 e S3) e D07 antes de S2.
- Riscos de qualidade observados: contratos congelados com partes ainda sem implementação (rotas `planned`, `plan2d`) podem exigir 2.0.0 quando forem construídas; não há regressão visual, então mudanças de token só são pegas pelo contraste.
- Próximo passo: encaminhado ao Orquestrador.
