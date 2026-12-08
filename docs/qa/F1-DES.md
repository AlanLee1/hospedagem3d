# Parecer QA · F1-DES

### Parecer QA F1-DES · ciclo 1
- Resultado: **APROVADO COM RESSALVAS**
- Data: 2026-12-07 · Relatório analisado: relatório de entrega F1-DES do Agente de Design (resumo repassado pelo Orquestrador: entregáveis, comando de reprodução e pendências declaradas)
- Escopo verificado: os 5 critérios de aceite do envelope F1-DES (`docs/plan/f1-tarefas.md`); C1 v0.2.0 (`contracts/design-tokens/`: `base.tokens.json`, `tenant-theme.schema.json`, `examples/`); C2 v0.2.0 (`docs/design/README.md`, `components.md`, `i18n-s1.md`, `mudancas-v0.md`); ferramenta `docs/design/tools/contrast.py`; checklist 5.2 da estratégia (Design).
- Ambiente: local, Windows, sem Docker; Python (o do PATH) e Node v26.13.0 com `ajv`/`ajv-formats` de `node_modules` · **sem commit**: os arquivos do Design estão não rastreados no Git local (`git status`: `?? contracts/`, `?? docs/design/`). O parecer vale para o conteúdo dos arquivos em 2026-12-07.
- Evidências:
  - `cd app && python docs/design/tools/contrast.py check` → `audit: 32/32 pares passam`, `valid: status=ok -> ok`, `bad-contrast: status=fallback-applied -> ok`, `schema recusa campo fora do C1 (color.3d): ok`, **exit 0**.
  - `python docs/design/tools/contrast.py audit` → tabela de 32 pares, todos "sim", exit 0.
  - Verificação independente em Node (não reusa o código Python; WCAG e OKLCH reimplementados a partir das fórmulas públicas, validação de schema com Ajv 2020 + formats): script em `C:\Users\aland\AppData\Local\Temp\claude\s\821157370743\scratchpad\qa-f1des.cjs` (rodar com o caminho de `app` como argumento). Resultados abaixo, em "Métricas".
  - Inspeção dos prints do canvas `../design/canvas/shots/Mobile-Entrada.png` e `Mobile-Estados.png`.
- Quebra proposital (suítes novas): não se aplica a suíte e2e. Equivalente para o schema: 10 temas inválidos gerados a partir do exemplo válido (campos fora do C1 na raiz e em cada objeto, formato de cor, `radius.scale` fora do enum, `logo` ausente, `tenantId` não uuid): **10/10 rejeitados pelo Ajv**.
- Checklist: Design (5.2) · itens ok 5 · parciais 2 (alta fidelidade 390/1440; fidelidade canvas × C2) · não verificados 0 do 5.2; do 5.1 não verificados: CI (não existe ainda) e commit (não há).

#### Critérios de aceite
| # | Critério | Resultado | Evidência |
|---|---|---|---|
| 1 | Tokens com `color.action.cta = #A9521F` | ok | `base.tokens.json` → `color.action.cta.$value = "#A9521F"`; `check` também confere. Branco sobre ele: 5,36:1 (recalculado em Node) |
| 2 | Estados do 3D com pista não cromática documentada | ok | `$extensions.com.hotelaria.cue` presente nos 5 estados do C6 (`available`, `selected`, `compared`, `dimmed`, `unavailable`); repetido em `README.md` §5 com rótulo acessível de cada estado e na `RoomStateLegend` |
| 3 | Todos os estados (carregando, vazio, sem disponibilidade, erro, sem WebGL, lento, sucesso) inventariados para S1 | ok | `README.md` §4: os 7 estados exigidos + sem datas, offline, 404 e erro do 3D, para T1 (planta), T2/T3 (3D) e T5 (lista); onde não se aplica está marcado "—" com motivo. Componentes (`components.md`) têm os estados correspondentes |
| 4 | Tema ruim demonstra o fallback com números de contraste calculados | ok | `bad-contrast.expected.json` recalculado de forma independente: mesmo resultado exato (ver Métricas) |
| 5 | Schema do tema só com os campos permitidos | ok | Folhas do schema: `tenantId`, `version` (metadados, como no exemplo do C1), `brand.primary`, `brand.accent`, `font.display`, `font.body`, `logo.url`, `logo.alt`, `radius.scale`. `additionalProperties: false` em todos os níveis; `radius` opcional aceito; ver "Quebra proposital" |

Outros itens do checklist 5.2:
| Item | Resultado | Evidência |
|---|---|---|
| Contraste ≥ 4,5:1 texto e ≥ 3:1 componentes/foco | ok com ressalva | 32/32 pares do audit passam e conferem com Node; pares fora do audit em D03 e D06 |
| Alvos ≥ 44 × 44 px | ok | `size.touch-min` 44 px e `size.marker-min` 44 px; regra geral no cabeçalho de `components.md` ("em tudo que é clicável"); Button `sm` 44, `icon` 44×44, FloorSelector 44, RoomMarker `tile` ≥ 44×44 e `label` 3D com área de toque 44 |
| Foco documentado | ok | `shadow.focus` (anel 3 px `#2E8FA3`: 3,28:1 sobre areia, 3,76:1 sobre card) e `shadow.focus-on-dark` (anel duplo, interno branco 10,11:1 sobre a cena) só com `:focus-visible`; ordem de foco/roving tabindex na planta, foco no `<h1>` do StateView, Esc no menu de idioma, rótulos DOM sobre o canvas para teclado |
| Estados do quarto distinguíveis sem cor | ok | critério 2; e regra do tile < 64 px ("contorno + ponto") |
| Mobile 390 e desktop 1440 para cada tela | **parcial** | T3 (3D no celular) e T4 (planta no desktop) só descritas; Lista e Estados só desenhadas no celular (D04, pendência declarada) |
| Requisitos de UX não negociáveis visíveis | ok | `Mobile-Entrada`: chips de destino (navegação guiada), preço dentro do marcador, planta 2D padrão, segmento "Lista", estado na URL e "Compartilhar" (`README.md` §1) |
| Chaves i18n completas em pt-BR, es, en | ok com ressalva | 105 chaves, nenhuma célula vazia, mesmos placeholders ICU nas 3 línguas; as 51 chaves citadas em `components.md`/`README.md` existem. Formato BRL em es inconsistente (D01). Revisão nativa pendente (declarada) |
| Nada de preço/marketing inventado | ok | Nenhuma chave i18n tem preço ou texto de marketing; categorias, POIs e descrições vêm do C3/C5; WhatsApp e o que faltar no seed = `[A_PREENCHER]`; chave `demo.illustrativeValues` para tenants de demonstração. Preços do canvas (R$ 690–1.890) são herdados do mockup v0 e estão registrados em `mudancas-v0.md` C1 como não normativos (vale o seed) |
| Posse de pastas | ok com ressalva | Só `contracts/design-tokens/` e `docs/design/`; resíduo `__pycache__` (D05) |

#### Defeitos
| ID | Severidade | Título | Status |
|---|---|---|---|
| F1-DES-D01 | S3 | Formato BRL em `es` documentado como `R$ 1.234`, mas a regra `Intl.NumberFormat(locale…)` dá outra saída | aberto (backlog) |
| F1-DES-D02 | S3 | Canvas `Mobile-Entrada` contradiz o C2 e não está em `mudancas-v0.md` (dimmed com preço; CTA da barra em verde) | aberto (backlog) |
| F1-DES-D03 | S3 | Barra do LoadProgress com 2,69:1 contra o trilho e par fora do audit | aberto (backlog) |
| F1-DES-D04 | S3 | Faltam telas de S1 em alta fidelidade nas duas larguras (T3, T4, Lista e Estados no desktop) | aberto (backlog; pendência declarada) |
| F1-DES-D05 | S4 | `docs/design/tools/__pycache__/contrast.cpython-315.pyc` no workspace e `.gitignore` sem `__pycache__/` | registrado |
| F1-DES-D06 | S4 | Cor do ícone dos botões `icon` sem token; `border.control` (1,70:1) declarado decorativo sem par de contraste para o ícone | registrado |
| F1-DES-D07 | S4 | `typography.*.fontSize`, `space`, `radius` e `motion.duration` como string (`"40px"`, `"120ms"`), não como objeto `{value, unit}` do formato W3C 2025 citado no próprio arquivo | registrado |

#### Métricas
| Meta | Perfil | Medido | Limiar | Baseline | Situação |
|---|---|---|---|---|---|
| Pares de token do audit (Python do Design) | `base.tokens.json` | 32/32 passam | 4,5:1 texto, 3:1 UI | — | ok |
| Recontagem independente (Node), amostra de 11 pares do audit | idem | 12,97 · 4,71 · 5,36 · 7,07 · 3,89 · 5,35 · 5,46 · 3,80 · 3,28 · 8,91 · 12,47 | idem | — | idênticos ao audit |
| Fallback do tema ruim (Node, OKLCH independente) | `#7FD1B9` / `#E9B949` | primary `#227A64` (14 passos; 5,20:1 vs branco, 4,54:1 vs areia); cta `#95710F` (12 passos; 4,51:1); hover `#806009` (5,84:1); entrada 1,79 / 1,56 / 1,82 | ≥ 4,5:1 | `.expected.json` | idêntico ao publicado |
| Tema válido | `#0E3B2E` / `#C8662B` | 0 passos; cta = token `#A9521F` (5,36:1), hover `#8E4318` (7,07:1) | ≥ 4,5:1 | `.expected.json` | idêntico |
| Schema C1 (Ajv 2020 + formats) | exemplos + 10 negativos | 2/2 válidos aceitos; 10/10 inválidos rejeitados | — | — | ok |
| Referências `{…}` e `$type` dos tokens | `base.tokens.json` | todas resolvem; todo token tem `$type` próprio ou herdado | — | — | ok |
| Pares fora do audit (informativo) | — | accent `#C8662B` sobre areia 3,40 (só texto grande: ok); foco `#2E8FA3` sozinho sobre a cena 2,68 (mitigado pelo anel branco); LoadProgress `#2E8FA3`/`#E2D9C8` 2,69 (D03); `dimmed` ring/fill sobre card ~1,3–1,6 (aceitável: o número com 5,35:1 identifica o botão) | — | — | ver D03 |

- Ressalvas e itens para o backlog: D01 a D04 (S3) entram no backlog do Design para antes do congelamento do C1/C2 na F2; D05 a D07 (S4) registrados. Pendências declaradas pelo Design, **não verificadas** e mantidas abertas: revisão de viabilidade pelo Frontend (adendo F1-FE), teste de usabilidade de 5 tarefas, revisão nativa de es/en, alinhamento do canvas ao seed F0 §4 (nomes, andares, numeração, preços).
- Riscos de qualidade observados:
  - Dois "desenhos" convivem (canvas ilustrativo e C2 normativo). Enquanto o canvas não for alinhado, o Frontend e a futura regressão visual podem tomar o canvas como referência; a regra "vale o C2/C1" precisa estar no topo do canvas e no parecer de fidelidade (checklist 5.3).
  - A regra de contraste do tema tem uma única implementação de referência (Python). Backend e Frontend vão reimplementá-la em TypeScript; um erro de arredondamento/gamut muda a cor efetiva. Recomendo que o teste de contrato C1 dos dois lados use os `.expected.json` como fixtures (a minha reimplementação em Node bateu byte a byte, o que mostra que é viável).
  - Pedidos de mudança ao C6 (zoom e `onProgress`) ainda sem resposta do Frontend: `SceneControls` e `LoadProgress` dependem deles.
- Próximo passo: encaminhado ao Orquestrador com APROVADO COM RESSALVAS. Reteste de D01 a D04 quando o Design publicar a correção (sem bloquear F1-FE).

#### F1-DES-D01 · Formato BRL em `es` inconsistente com a regra `Intl` · S3
- Ambiente/projeto: local, Node v26.13.0 (ICU completo)
- Passos: 1. Ler `docs/design/i18n-s1.md`, seção "Formatação", linha "Moeda". 2. Executar `new Intl.NumberFormat(l, {style:'currency', currency:'BRL', maximumFractionDigits:0}).format(1234)` para `pt-BR`, `es`, `en`, `es-AR`, `es-PY`.
- Esperado: a saída da regra documentada é igual ao exemplo da coluna `es` (`R$ 1.234`).
- Obtido: `pt-BR` "R$ 1.234" (ok), `en` "R$1,234" (ok), **`es` "1234 BRL"**, `es-AR` e `es-PY` "BRL 1.234". Nenhum locale espanhol dá `R$ 1.234`.
- Evidência: saída do comando acima neste parecer.
- Contrato ou critério violado: C2 (`i18n-s1.md`); objetivo do envelope ("o Frontend implementa S1 sem perguntar nada"). O Design precisa decidir o locale de formatação em `es` (ex.: formatar moeda sempre com `pt-BR`, ou `es-AR`) e corrigir o exemplo.

#### F1-DES-D02 · Canvas de S1 contradiz o C2 sem registro em `mudancas-v0.md` · S3
- Ambiente/projeto: `../design/canvas/shots/Mobile-Entrada.png`
- Passos: 1. Abrir o print. 2. Comparar com `base.tokens.json` (`color.3d.dimmed.$extensions.com.hotelaria.cue`) e `components.md` (SelectionActionBar).
- Esperado: o canvas segue o C2, ou cada diferença está em `mudancas-v0.md` parte C.
- Obtido: (a) A205 e A206 em `dimmed` mostram "R$ 890", mas a pista do C1 é "sem preço", e é justamente ela que separa `dimmed` de `available` sem cor; (b) o botão principal da barra ("Ver A202 · R$ 940/noite") está em verde (`brand.primary`), mas o C2 diz `Button cta` (`#A9521F`). A parte C de `mudancas-v0.md` lista preços, nomes, andares e numeração, mas não essas duas diferenças.
- Evidência: print citado.
- Contrato ou critério violado: C2; critério 2 do envelope (a pista não cromática fica ambígua para quem olhar o canvas).

#### F1-DES-D03 · Barra do LoadProgress abaixo de 3:1 e par fora do audit · S3
- Ambiente/projeto: local, Node
- Passos: 1. `components.md` → "Skeleton e LoadProgress": barra `feedback.focus-ring` (`#2E8FA3`) sobre `border.subtle` (`#E2D9C8`). 2. Calcular o contraste.
- Esperado: ≥ 3:1 (WCAG 1.4.11, checklist 5.2 "componentes ≥ 3:1"), e o par no `contrast.py audit`.
- Obtido: 2,69:1; o par não está em `AUDIT_PAIRS`. A legenda de carregamento da página (`state.loading.*`) não traz a porcentagem em texto, então a quantidade só aparece na barra (e em `aria-valuenow`). Classificado S3, e não S2, porque a informação de progresso não é necessária para concluir nenhuma tarefa e o estado "carregando" está em texto. Correção simples: escurecer o preenchimento ou mostrar `{percent}%` na legenda.
- Evidência: cálculo em Node neste parecer.
- Contrato ou critério violado: C1/C2, checklist 5.2.

#### F1-DES-D04 · Telas de S1 sem alta fidelidade nas duas larguras · S3
- Ambiente/projeto: `README.md` §3; `../design/canvas/project/`
- Passos: conferir o inventário T1–T6 contra os arquivos do canvas.
- Esperado (checklist 5.2): cada tela da fatia em 390 px e 1440 px.
- Obtido: T3 (3D no celular) e T4 (planta 2D no desktop) só descritas em texto; T5 (Lista) e T6 (Estados) só desenhadas no celular. Declarado pelo Design como pendência (`mudancas-v0.md` C5). O envelope não exige alta fidelidade explicitamente, e as descrições compõem componentes já especificados, por isso S3.
- Evidência: `README.md` §3, lista de arquivos do canvas.
- Contrato ou critério violado: checklist 5.2 ("Mobile 390 px e desktop 1440 px").

#### F1-DES-D05 · Bytecode Python na pasta do Design · S4
- Obtido: `docs/design/tools/__pycache__/contrast.cpython-315.pyc` existe e o `.gitignore` da raiz não ignora `__pycache__/`; o próximo commit levaria o `.pyc`. Apagar a pasta (Design) e pedir ao DevOps `__pycache__/` e `*.pyc` no `.gitignore`.

#### F1-DES-D06 · Cor do ícone dos botões `icon` sem token · S4
- Obtido: `Button icon`, `LanguageSwitcher` e `PlaceChips` usam contorno `color.border.control` (1,70:1, declarado decorativo no audit). Pelo WCAG isso só é aceitável se o ícone ou o texto identificarem o controle com ≥ 3:1, mas a cor do ícone não está especificada em `components.md` nem tem par no audit. Indicar o token do ícone (ex.: `color.brand.primary` ou `color.text.primary`) e auditar o par.

#### F1-DES-D07 · Dimensões e durações como string no formato W3C 2025 · S4
- Obtido: o arquivo cita "W3C Design Tokens, rascunho 2025", mas usa `"40px"`/`"120ms"`. No formato 2025, `dimension` e `duration` são objetos `{ "value": 40, "unit": "px" }`. Ferramentas antigas aceitam string; registrar a versão do formato seguida ou converter antes do congelamento na F2 (afeta o gerador de CSS vars do Frontend).
