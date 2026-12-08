### Parecer QA F1-FE · ciclo 1
- Resultado: **REPROVADO** (1 defeito S2 aberto: F1-FE-D01, acessibilidade; o restante está aprovado e só precisa de reteste do D01 + regressão)
- Data: 2026-12-08 · Relatório analisado: relatório de entrega do Frontend para F1-FE (via Orquestrador), commit `2994451`
- Escopo verificado: critérios de aceite do envelope F1-FE e do Adendo (marcas `r3d:*`, `?perf=1`, `data-testid`, pedido de mudança C6 do Design); C6 v0.2.0 (`contracts/scene/scene-controller.ts`); consumo de C1 v0.2.0, C3 e C5; checklist 5.3 da estratégia
- Ambiente: local, Windows 11, Node 26 / npm 11, sem Docker; `vite preview` do build demo (MSW + fixtures gravadas) · commit `2994451` (HEAD `a8361fe` só acrescenta `docs/plan/f2-pendencias.md`, sem mudança de código)
- Evidências: logs de `typecheck`/`lint`/`test` por workspace (reexecutados pelo QA); medição de bundle com script próprio do QA (independente do `measure-bundle.mjs`); `apps/guest/spike-report/spike-report.json` (reexecutado); suíte `tests/e2e` (Playwright, projetos `android-mid`, `desktop-chrome`, `sem-webgl`) com relatório em `tests/e2e/playwright-report/` (ignorado pelo Git); sessões Playwright exploratórias em 390 × 844, 1440 × 900 e sem WebGL (`--disable-webgl --disable-3d-apis`)
- Quebra proposital (regra de lint): `import * as THREE from 'three'` e `export * from 'three'` em `apps/guest/src/` e `import { Scene } from 'three'` em `packages/ui/src/` → `eslint` falhou (exit 1, `no-restricted-imports`) nos três; `export const load = () => import('three')` em `apps/guest` **passou** (ver D02). Arquivos temporários removidos; `git status` limpo no código do Frontend.
- Checklist: Frontend (5.3) · itens ok 6 · com defeito 2 (axe, tipos de API) · não verificados 3 (GPU 5×, NVDA/teclado completo, `prefers-reduced-motion`: manual ou CI)

#### Critérios de aceite
| # | Critério | Resultado | Evidência |
|---|---|---|---|
| 1 | `npm run build -w apps/guest` gera estático | ok | `tsc && vite build` exit 0; `dist/` com `index.html`, `404.html` (SPA no Pages), `mockServiceWorker.js`, chunks `three-*.js` e `browser-*.js` (MSW) separados |
| 2 | `npm test` verde | ok | 7 workspaces de front: tooling 3, domain 33, api-client 6, scene 17, ui 7, i18n 7, guest 19 testes; 0 falha; `typecheck` e `lint` exit 0 em todos; `build` exit 0 nos pacotes. Cobertura (linhas): domain 100 % (ramos 95 %, limiar 80 % configurado), scene 99,5 % (exclui `src/three/**`, coberto por `three.test.ts` em jsdom com mocks), ui 99 %, i18n 100 %, guest 88 %. Nenhum `.only`/`.skip`/`xit`/`fixme` |
| 3 | Nenhum import de `three` fora de `packages/scene` (regra de lint) | ok, com lacuna | Regra `no-restricted-imports` em `packages/tooling/eslint.base.js`, liberada só em `packages/scene/src/three/**`; em apps, import estático de `@resort3d/scene/three` também é erro. Quebra proposital falhou o lint como esperado. Lacuna: `import('three')` dinâmico não é pego (D02). `grep` não encontrou `three` fora de `packages/scene` |
| 4 | Tipos de API gerados, nenhum escrito à mão | **falha parcial** | `packages/api-client/src/generated/guest/types.gen.ts` gerado por `@hey-api/openapi-ts` a partir de `contracts/api/guest.openapi.yaml`; `generate:check` confirma "em dia"; `index.ts` só reexporta/indexa tipos gerados. Exceção: `AnalyticsEvent` em `apps/guest/src/app/analytics.ts` replica à mão o `Event`/`Base` gerado do C9 (D03) |
| 5 | JS inicial < 200 KB gzip sem o 3D (medido) | ok | Medição do QA (gzip nível 9, entrada + imports estáticos transitivos): **109,3 KB** no build demo e **109,2 KB** no build com API (`VITE_API_BASE_URL`), um único chunk inicial, sem `three`. Lazy: `three` 156,1 KB, meshopt 7,1 KB, MSW 162,7 KB + gravações 6,6 KB (só demo). No demo o MSW é aguardado antes do primeiro render: ≈ 279 KB no caminho crítico (o Frontend declarou 272 KB); aceitável por ser só o build de demonstração |
| 6 | Spike documenta tempo de carga e tamanho | ok | `npm run measure:spike` reexecutado: modelo de teste 13,6 KB, `scene-ready` 257 ms após o pedido; modelo de estresse 7,7 MB: 316 ms sem limitação, **8,8 s** em "fast-4g + CPU 4×" e 4,4 fps no SwiftShader. Indicativo (sem GPU real; perfil diferente do "4G emulado" da estratégia 3.2) |
| A1 | Marcas `r3d:plan2d-interactive`, `r3d:scene-requested`, `r3d:scene-ready` | ok | Lidas via `performance.getEntriesByName` em todos os projetos; plan2d ≈ 300 ms local sem limitação; 3D pronto ≈ 100–250 ms após o pedido com o modelo de teste |
| A2 | `?perf=1` / `window.__r3dPerf` | ok | Usado pelo spike (`frames.medianFps`, `p95FrameMs`) |
| A3 | `data-testid` `room-<número>`, `poi-<id>` | ok | `room-A-403` etc. nas formas SVG (com `role="button"`, `aria-label` e `data-state`); `poi-*` nos chips |
| A4 | Pedido de mudança C6 do Design (zoom limitado, `onProgress`) | ok | C6 v0.2.0 com changelog: `load(…, { onProgress, signal })`, `zoom`/`getZoomState` limitados a `camera.limits`, `onError`, `SceneLoadError`, `FocusTarget` com `floor`. Os três últimos vão além do pedido; são MINOR e compatíveis, registrados no changelog (ver Ressalvas) |

#### Verificação funcional (Playwright, build demo)
| Verificação | 390 px (Pixel 5 / 390 × 844) | 1440 px | Sem WebGL |
|---|---|---|---|
| `/` redireciona para `/resort-demo` | ok | ok | ok |
| Planta 2D desenhada e interativa (toque/clique seleciona, `data-state="selected"`, `room=` na URL) | ok | ok | ok |
| Teclado na planta (setas movem o foco entre quartos com roving tabindex, Enter seleciona) | ok | — | — |
| Lista com preço por noite e total sem clique | ok (`R$ 794/noite · R$ 3.176 no total`) | ok | ok |
| Troca para 3D: `view=3d`, canvas visível, `r3d:scene-ready`, planta oculta, evento `scene_loaded` | ok | ok (3D é o padrão no desktop, conforme o inventário do Design) | 3D `aria-disabled`, faixa `banner-no-webgl`, evento `webgl_unavailable`; guarda confirma `getContext('webgl2'/'webgl') === null` |
| Recarregar restaura busca, quarto, andar e visão (inclusive 3D) | ok | ok | ok (2D) |
| Voltar do navegador restaura a URL anterior | ok | — | — |
| es / en sem chave crua | ok (`794 R$/noche`, `R$794/night`, conforme D01) | — | — |
| axe (wcag2a/aa, 21a/aa, 22aa) sem serious/critical | **falha** (D01, 11 nós) | **falha** (D01, 1 nó) | **falha** (D01, 11 nós) |

#### Defeitos
| ID | Severidade | Título | Status |
|---|---|---|---|
| F1-FE-D01 | S2 | axe `label-content-name-mismatch` (WCAG 2.5.3 Rótulo no nome, nível A): o texto visível não está no nome acessível do seletor de idioma e dos quartos da planta | aberto |
| F1-FE-D02 | S3 | Regra de lint não pega `import('three')` dinâmico fora de `packages/scene` | aberto |
| F1-FE-D03 | S3 | `AnalyticsEvent` escrito à mão em `apps/guest/src/app/analytics.ts` em vez do tipo gerado do C9 | aberto |
| F1-FE-D04 | S3 | axe `page-has-heading-one` (moderate): a página não tem `h1` | aberto |
| F1-FE-D05 | S3 | `logoUrl` das fixtures aponta para `http://resort-demo.localhost/assets/logo.svg`: requisição falha e erro no console em toda página (risco declarado; pendência P4) | aberto (Backend + Frontend, P4) |
| F1-FE-D06 | S4 | Checagem de drift dos tipos gerados (`generate:check`) não está em `lint`/`test`; `test`/`typecheck` regeneram e escondem arquivo gerado desatualizado no Git | aberto |
| F1-FE-D07 | S4 | Em 1440 px o seletor de visão mostra Planta/3D/Lista; o C2 pede a variante `two` em lg+ (3D, Planta 2D; Lista pelo link do header). Confirmar com o Design | aberto (Design confirma) |

#### Métricas
| Meta | Perfil | Medido | Limiar | Baseline | Situação |
|---|---|---|---|---|---|
| JS inicial gzip sem o 3D | build de produção (API) e demo | 109,2 KB / 109,3 KB | ≤ 200 KB | — (primeira medição; vira baseline após APROVADO) | ok |
| `r3d:plan2d-interactive` | local, sem limitação | ≈ 300 ms | ≤ 2 500 ms (oficial: CI, `android-mid-4g`) | — | indicativo ok |
| `r3d:plan2d-interactive` | spike "fast-4g + CPU 4×" | 1 600 ms | ≤ 2 500 ms | — | indicativo ok |
| 3D utilizável (`scene-requested` → `scene-ready`) | spike, estresse 7,7 MB, "fast-4g + CPU 4×" | 8 826 ms | ≤ 6 000 ms | — | indicativo, modelo sintético; não vale para a meta (falta modelo real e perfil oficial) |
| 30 fps em `low` | — | 4,4 fps no SwiftShader (estresse) | ≥ 30 fps em aparelho físico | — | não verificado (M oficial) |
| axe serious/critical | 390, 1440, sem WebGL | 1 regra, 11 nós | 0 | — | falha (D01) |
| Cobertura `packages/domain` | vitest v8 | linhas 100 %, ramos 95 % | ≥ 80 % | — | ok |

- Ressalvas e itens para o backlog:
  - C6 v0.2.0 inclui `onError`, `SceneLoadError` e `FocusTarget.floor` além do pedido do Design. São MINOR e compatíveis; o Orquestrador registra a aprovação antes do congelamento na F2.
  - "Térreo" abre por padrão mesmo quando o andar não tem quarto livre (todos `unavailable` em DS-01; há link "próximo andar com quarto livre"). Não é defeito pelo C2 atual; vale avaliar com o Design.
  - Categoria "Acessível Térreo" aparece esgotada em todas as buscas gravadas (ligado ao P1, nível do térreo). Reavaliar após regravar as fixtures.
  - Preço sem centavos (decisão do Design em `i18n-s1.md`): as fixtures não têm centavos; se o motor real devolver centavos, o arredondamento passa a exibir valor diferente do cobrado. Registrar no C3 ou no Design antes do adaptador real.
- Não verificados (motivo): vazamento de GPU ao entrar e sair 5× (precisa de `renderer.info` exposto em `?perf=1` ou de execução no CI/aparelho; pedido ao Frontend); NVDA e auditoria completa de teclado (manual, próxima sessão); `prefers-reduced-motion` (projeto `movimento-reduzido` ainda não criado); Lighthouse e perfil 4G oficial (CI); WebKit e Firefox (motores não instalados localmente).
- Riscos de qualidade observados: as fixtures do mock têm datas fixas (2027-01-10 a 14) e o mock devolve 503 para outra busca; os testes e2e locais ficam presos a essas datas até haver API em pé (compose ou preview da Vercel). Com a hospedagem final do ADR-0006 (Vercel + PostgreSQL gerenciado padrão + storage S3), `GUEST_BASE_PATH`/`404.html` só continuam necessários para a demo no GitHub Pages; a medição oficial segue no CI contra o compose, e a fumaça no preview da Vercel entra como coluna própria (estratégia v0.2, 6.6 e 7).
- Próximo passo: devolver ao Frontend para corrigir D01 (obrigatório) e, de preferência, D02, D03, D04 e D06 no mesmo ciclo; reteste do D01 + regressão com `npm test -w tests/e2e` (o teste de axe da suíte desliga só a regra do D01, com o ID anotado; retirar a exclusão no reteste).

#### F1-FE-D01 · axe `label-content-name-mismatch` (WCAG 2.5.3) · S2
- Ambiente/projeto: local, `android-mid`, `desktop-chrome` e `sem-webgl`, commit `2994451`
- Passos: 1. `npm run build -w apps/guest && npm run preview -w apps/guest`. 2. Abrir `/resort-demo?checkIn=2027-01-10&checkOut=2027-01-14&adults=2&floor=a-f4&view=plan` em 390 × 844. 3. Rodar `@axe-core/playwright` com as tags `wcag2a, wcag2aa, wcag21a, wcag21aa, wcag22aa`.
- Esperado: 0 violação `serious`/`critical` (estratégia 6.3).
- Obtido: `label-content-name-mismatch` (serious). Botão de idioma: texto visível "PT", nome "Idioma: Português". Cada quarto da planta (`#room-A-401`…`#room-A-410`): texto visível "A-401 Esgotado" ou "A-403 R$ 2.518", nome "Quarto A-401, Suíte Master, esgotado nas datas escolhidas". Quem usa controle por voz e diz o que vê ("PT", "A-403 R$ 2.518") não aciona o elemento. No desktop só o botão de idioma aparece (a planta fica oculta sob o 3D).
- Sugestão (não normativa): nome começando pelo texto visível, por exemplo "PT, idioma: Português" e "A-403, R$ 2.518 por noite, Suíte Master, disponível"; o resto pode ir para `aria-describedby`.
- Evidência: saída do axe na sessão do QA; o teste `axe: sem violações serious/critical` de `tests/e2e/specs/s1-smoke.spec.ts` falha se a exclusão `KNOWN_AXE_DEFECTS` (`fixtures/app.ts`) for removida.
- Contrato ou critério violado: meta transversal de acessibilidade (WCAG 2.2 AA), checklist 5.3 "axe sem violações serious ou critical".

#### F1-FE-D02 · Lint não pega `import('three')` dinâmico · S3
- Passos: criar `apps/guest/src/x.ts` com `export const load = () => import('three');` e rodar `npx eslint src` em `apps/guest`.
- Esperado: erro `no-restricted-imports`, como no import estático.
- Obtido: lint passa (a regra do ESLint não cobre `ImportExpression`).
- Sugestão: `no-restricted-syntax` com o seletor `ImportExpression[source.value=/^(three|@react-three\/)/]` mais um caso em `packages/tooling/no-three.test.js`.
- Critério violado: "nenhum import de `three` fora de `packages/scene`" (envelope F1-FE).

#### F1-FE-D03 · `AnalyticsEvent` escrito à mão · S3
- Obtido: `apps/guest/src/app/analytics.ts` declara `interface AnalyticsEvent` com os campos do C9, embora `packages/api-client/src/generated/guest/types.gen.ts` já gere `EventsSchema`/`Event`/`Base` a partir de `POST /v1/events`.
- Esperado: reexportar o tipo gerado (o nome do evento pode continuar restrito por união local derivada dele).
- Por que S3 e não S1: os eventos ainda não são enviados (S6); o desvio fica no tipo, não no tráfego. Corrigir antes da S6.
- Critério violado: "tipos de API gerados, nenhum escrito à mão" (envelope F1-FE; prompt 03).

#### F1-FE-D04 · Página sem `h1` · S3
- Obtido: axe `page-has-heading-one` (moderate) em todas as visões; o primeiro título é `h2` ("Térreo").
- Esperado: um `h1` (o nome do resort pode ficar visualmente oculto no celular).

#### F1-FE-D05 · Logo das fixtures quebra · S3
- Obtido: `GET http://resort-demo.localhost/assets/logo.svg` falha (`net::ERR_FAILED`) em toda carga, com erro no console. Já declarado pelo Frontend e listado como P4 em `docs/plan/f2-pendencias.md`.
- Esperado: logo servido por caminho relativo/storage; fixtures regravadas.

#### F1-FE-D06 · Drift dos tipos gerados fora do pipeline · S4
- Obtido: `generate:check` existe mas não roda em `lint`/`test`; `test` e `typecheck` executam `generate` antes, o que reescreve `src/generated/` em silêncio. Um commit com tipos gerados desatualizados passa nos testes.
- Esperado: `generate:check` no `lint` (ou no CI) para o arquivo versionado nunca divergir do OpenAPI.

#### F1-FE-D07 · Seletor de visão em lg+ · S4
- Obtido: em 1440 px aparecem os três segmentos (Planta, 3D, Lista).
- Esperado (C2, `components.md` ViewModeSwitch): variante `two` em lg+ (3D, Planta 2D) e Lista pelo link "Ver em lista" do header. Diferença a aprovar ou corrigir com o Design.
