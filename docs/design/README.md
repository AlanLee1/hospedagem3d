# Design · C2 · Fundações e fatias S1 a S4

> Dono: Agente de Design · **C2 v1.4.0** (S5: painel do gestor; antes, v1.3.0) (S4: handoff e compartilhar; antes, v1.2.0 da S3) sobre a v1.0.0 congelada na F2; C1 continua v1.0.0 (S2 e S3 não criam tokens) · 2026-12-09
> Mudanças só por pedido de mudança (`06-contratos.md`). O congelamento vale para o escopo de S1; telas e componentes de S2 em diante entram em versões novas.
> Fonte das telas: `../../../design/canvas/project/*.dc.html` (prévias em `../../../design/canvas/shots/`). O FigCraft é cópia. **A fonte de verdade dos tokens é `contracts/design-tokens/base.tokens.json` (C1).**

| Documento | Conteúdo |
|---|---|
| este arquivo | fluxos, escopo de S1, inventário de telas e estados |
| [`components.md`](components.md) | especificação C2 dos componentes de S1 a S3 |
| [`telas-s2.md`](telas-s2.md) | wireframes de S2 e das telas que faltavam (F1-DES-D04) |
| [`i18n-s1.md`](i18n-s1.md) | chaves i18n de S1 a S3 em pt-BR, es e en |
| [`telas-s3.md`](telas-s3.md) | wireframes de S3 (card, tour, comparação, lista, resumo) |
| [`telas-s5.md`](telas-s5.md) | telas, estados e regras de teclado e foco do painel do gestor (S5) |
| [`mudancas-v0.md`](mudancas-v0.md) | o que mudou em relação ao mockup v0 e por quê |
| [`tools/contrast.py`](tools/contrast.py) | contraste WCAG dos tokens e fallback do tema (regra normativa do C1) |

## 1. Fluxos

### Hóspede (desenho: `Fluxos.dc.html`)

Quatro entradas, todas chegam à mesma rota `/{slug}` com o estado na URL (contexto §3.7):

| Entrada | Parâmetros na URL | Abre em |
|---|---|---|
| Botão no hero do site do resort | nenhum | Entrada do resort, **sem datas** (estado E0) |
| Após a busca no site do resort | `checkIn`, `checkOut`, `adults`, `childrenAges` | Entrada do resort com preços |
| Página da acomodação | + `category` | Entrada focada no bloco da categoria; quartos de outras categorias `dimmed` |
| Link compartilhado | + `room` (+ filtros) | Entrada com o quarto `selected` e a câmera/planta nele |

Caminho principal: Entrada (planta 2D no celular, 3D no desktop) → Filtros (S2) → Card do quarto (S3) → Tour / Comparar / Compartilhar (S3–S4) → Resumo (S4) → checkout do resort (fora do produto).
Saídas sempre disponíveis: "Ver em lista", "Visão geral", idioma.

### Gestor

Login → Modelo 3D e plantas (validação automática) → Mapeamento quarto ↔ nó 3D ↔ forma 2D → Tema (alerta de contraste) → Motor de reservas (status e quarto exato) → Publicar → Métricas (C9). Alta fidelidade do gestor: [`telas-s5.md`](telas-s5.md) (S5).

## 2. Escopo da fatia S1 · "Explorar o resort"

Critérios do plano F0: `/{slug}` abre; planta 2D interativa; 3D sob demanda; POIs clicáveis focam a câmera; "voltar à visão geral"; sem WebGL → 2D + lista; tema do tenant aplicado.

Em S1 entram: cabeçalho com marca do tenant, resumo da busca (somente leitura; "Alterar" leva à busca de S2), troca Planta/3D/Lista, navegação por destinos (blocos e POIs), seletor de andar, planta 2D com marcadores de quarto, cena 3D com rótulos e controles limitados, legenda de estados, seleção de quarto com barra de ação, lista equivalente e todos os estados abaixo.
Ficam para depois: painel de filtros e busca (S2), card/tour/comparar (S3), resumo e handoff (S4). Os pontos de entrada desses fluxos aparecem em S1 e estão marcados em `components.md` com a fatia que os ativa.

## 3. Inventário de telas de S1

| ID | Tela | Desenho | Breakpoint | Observação |
|---|---|---|---|---|
| T1 | Entrada do resort · planta 2D | `Mobile-Entrada` | sm, md | Padrão no celular e tablet |
| T2 | Explorar em 3D | `Desktop-Explorar` (coluna central) | lg, xl | Padrão no desktop se WebGL ok. Em S1 a coluna de filtros mostra só o título e fica vazia (S2); o painel direito mostra o resumo do quarto selecionado (S3 completa) |
| T3 | 3D sob demanda · celular | *não desenhada em alta*: mesma casca de T1, área da planta trocada pela cena de T2, controles de câmera empilhados à direita, chips de destino em rolagem horizontal | sm, md | Pendência de S2/S3 (F1-DES-D04), ver §7 |
| T4 | Planta 2D · desktop | *não desenhada em alta*: T2 com o conteúdo de T1 (seletor de andar + planta) no lugar da cena | lg, xl | Pendência de S2/S3 (F1-DES-D04) |
| T5 | Ver em lista | `Mobile-Lista` | todos | No desktop: mesma lista na coluna central, cards em 2 colunas a partir de `lg` |
| T6 | Estados | `Mobile-Estados` | todos | Ver seção 4 |

## 4. Estados por tela (S1)

Legenda: ✓ desenhado no canvas · D descrito aqui (sem alta fidelidade) · — não se aplica.

| Estado | T1 Planta | T2/T3 3D | T5 Lista | Comportamento e texto (chaves em `i18n-s1.md`) |
|---|---|---|---|---|
| **E0 Sem datas** (entrada pelo hero) | D | D | D | Marcadores sem preço, só número e contorno (`available`); faixa informativa "Escolha as datas para ver preços" + botão "Escolher datas" (abre a busca de S2). A barra de ação some. `state.noDates.*` |
| **Carregando** | ✓ | D | D | Planta: skeleton da grade (`Mobile-Estados` 1) e barra de progresso "Buscando preços para {datas}…". 3D: a planta continua visível e utilizável; botão 3D mostra progresso `{percent}%` e "Cancelar". Lista: 3 cards skeleton. Skeleton só depois de 300 ms (evita piscar). `state.loading.*` |
| **Rede lenta** (> 3 s sem resposta ou `navigator.connection.effectiveType` 2g/3g) | ✓ | D | D | Faixa info "Conexão lenta. A planta aparece primeiro; o 3D carrega depois, se você pedir." O 3D nunca é baixado automaticamente nesse estado, nem no celular. `state.slow.*` |
| **Vazio** (nenhum quarto no andar/bloco visível) | D | D | D | Em S1 o vazio vem do andar sem quartos livres: mensagem no lugar da grade "Nenhum quarto livre neste andar" + "Ver próximo quarto disponível". O vazio por filtros (`Mobile-Estados` 4) é de S2. `state.emptyFloor.*` |
| **Sem disponibilidade** (resort lotado nas datas) | ✓ | ✓ | ✓ | Tela cheia `Mobile-Estados` 3: título, frase com ocupação e datas, até 2 datas próximas com vaga (vindas do C3; se o motor não devolver, o bloco some), "Falar com o resort no WhatsApp" (link do tenant; some se não houver). A planta/3D continua acessível por "Ver a planta mesmo assim" com todos os quartos `unavailable`. `state.noAvailability.*` |
| **Erro** do motor de reservas (C3 5xx/timeout) | ✓ | ✓ | ✓ | `Mobile-Estados` 5: "Não conseguimos consultar os preços agora", "Tentar de novo", "Reservar pelo WhatsApp do resort", código do erro (campo `code` do Problem Details). Datas e filtros permanecem na URL. `state.engineError.*` |
| **Erro** resort não encontrado (404 do `GET /v1/resorts/{slug}`) | D | D | D | Página simples sem tema do tenant (tema do SaaS): "Não encontramos este resort" + texto, sem ações de reserva. `state.notFound.*` |
| **Erro** ao baixar o 3D (asset falhou) | — | D | — | Volta para a planta, faixa warn "Não foi possível abrir o 3D agora. A planta mostra os mesmos quartos." + "Tentar o 3D de novo". `state.sceneError.*` |
| **Sem WebGL** | ✓ | ✓ | — | `Mobile-Estados` 2: faixa warn "O 3D não abre neste aparelho. A planta e a lista mostram os mesmos quartos, preços e distâncias." O segmento 3D fica `aria-disabled="true"` com o mesmo texto como descrição; no desktop a tela abre na planta (T4). Evento C9 `webgl_unavailable`. `state.noWebgl.*` |
| **Offline** (`navigator.onLine === false` ou falha de rede) | D | D | D | Faixa warn persistente "Você está sem internet. Mostramos o que já foi carregado." Preços já exibidos ganham "(pode ter mudado)". `state.offline.*` |
| **Sucesso** | ✓ | ✓ | ✓ | Em S1 o sucesso é a cena pronta: T1/T2/T5 com conteúdo. Ao terminar o 3D sob demanda, a troca planta → 3D anuncia "Vista 3D pronta" em `aria-live="polite"`, sem toast visual. Seleção de quarto: marcador `selected` + barra de ação com preço. O sucesso do handoff (`Mobile-Estados` 6) é de S4. `state.sceneReady` |

Regras transversais dos estados:
- Toda mensagem de estado tem ícone + texto; nenhuma depende de cor.
- Erros e vazios nunca apagam a busca: a URL é a fonte do estado.
- Tempo: progresso visível após 300 ms; "rede lenta" após 3 s; timeout do C3 tratado como erro após 10 s (valor do Backend prevalece se o C3 definir outro).

## 5. Estados de quarto (3D e 2D)

Os cinco estados da porta `SceneController.setRoomStates` (C6). Cores em `color.3d.*` (C1, não sobrescrevíveis pelo tenant). A pista não cromática está em `$extensions.com.hotelaria.cue` de cada estado:

| Estado | Pista não cromática | Rótulo acessível (pt-BR) | Contraste do texto |
|---|---|---|---|
| `available` | preço dentro do marcador + contorno sólido | "Quarto {n}, {categoria}, disponível, {preço} por noite" | 12,47:1 |
| `selected` | ícone ✓ + anel duplo | "… selecionado" (+ `aria-pressed="true"`) | 12,47:1 |
| `compared` | selo numerado 1–3 | "… na comparação, posição {k}" | 8,91:1 |
| `dimmed` | **sem preço**, sem contorno forte | "… fora dos filtros" | 5,35:1 |
| `unavailable` | contorno tracejado + número riscado + × + "Esgotado" | "… esgotado nas datas escolhidas" | 5,46:1 |

A legenda (componente `RoomStateLegend`) mostra sempre os cinco, com os mesmos glifos. Tabela completa de contraste: `python docs/design/tools/contrast.py audit`.

## 6. Tema do tenant

- Campos: só os do `tenant-theme.schema.json` (C1). Validação + fallback: `python docs/design/tools/contrast.py check`.
- `examples/tenant-theme.valid.json` (Resort Demo, cores do SaaS) → `status: ok`, CTA = token fixo `#A9521F`.
- `examples/tenant-theme.bad-contrast.json` (Resort Teste, `#7FD1B9` / `#E9B949`) → resultado esperado em `examples/tenant-theme.bad-contrast.expected.json`:

| Par | Entrada | Efetivo | Passos de 2% L |
|---|---|---|---|
| primary × #FFFFFF | #7FD1B9 · 1,79:1 | #227A64 · 5,20:1 | 14 |
| primary × surface.base | #7FD1B9 · 1,56:1 | #227A64 · 4,54:1 | (mesmos) |
| cta × #FFFFFF | #E9B949 · 1,82:1 | #95710F · 4,51:1 | 12 |
| cta-hover × #FFFFFF | — | #806009 · 5,84:1 | L − 0,06 |

O painel (S5) mostra a cor escolhida, a efetiva e as mensagens `warnings[]`; o hóspede vê só as efetivas.

## 7. Pendências depois do congelamento

| Item | Quando | Dono |
|---|---|---|
| F1-DES-D04: T3, T4, Lista e Estados no desktop têm wireframe e composição em `telas-s2.md`; alta fidelidade no canvas ainda não feita (S3 também só em wireframe, `telas-s3.md`) | S4 | Design |
| S1-QA-D06 ("Próximo livre" no topo esquerdo abaixo de 1024 px): registrado no C2 v1.1.0 | feito | Design |
| Datas alternativas no estado lotado: o C3 não as devolve; bloco oculto | quando o C3 oferecer | Backend |
| Alinhar o canvas ao C2 e ao seed (`mudancas-v0.md`, parte C) | S2/S3 | Design |
| Nomes acessíveis sem repetição (F1-FE-D08, proposta em `i18n-s1.md`) | quando os testes forem ajustados | Design, Frontend, QA |
| Revisão de viabilidade pelo Frontend, teste de usabilidade de 5 tarefas e revisão nativa de es/en: **não feitos** | antes do piloto | Orquestrador |
