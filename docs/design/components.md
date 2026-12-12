# C2 · Componentes das fatias S1 a S5

> Changelog v1.4.0 (S5, compatível; só acrescenta): painel do gestor, seção "S5 · Painel" no fim deste arquivo (AdminShell, LoginForm, FormField, ResortForm, ThemeEditor, ContrastAlert, ThemePreview, UploadCard, ValidationChecklist, PendingList, MappingPanel, PublishBar, ExactRoomRule); regras transversais de teclado e foco em [`telas-s5.md`](telas-s5.md). Nenhum token novo (C1 segue v1.0.0).
>
> Changelog v1.3.0 (S4, compatível): BookingSummary ativado (handoff, estados gerando/lento/expirado/indisponível/erro do motor/redirecionando); novos ShareSheet, ReturnBanner e prévia Open Graph; S3-QA-D19 e D20 resolvidos no C2 (PlaceChips e CompareTray); AppHeader: "Compartilhar" abre o ShareSheet.
>
> Changelog v1.2.2 (patch): S3 · layout do painel do quarto: de 1024 a 1439 px a página reserva 360 px para o painel (não sobrepõe o conteúdo); abaixo de 1280 px o FilterPanel fica oculto com o card aberto (chips de ActiveFilters seguem); Esc fecha o card e devolve o foco a quem o abriu; sem datas, o toque no quarto (planta ou 3D) abre o card.
>
> Changelog v1.2.1 (patch): na URL, `room` é o número do quarto (ex.: A-101) e `compare` usa `roomId` (S3-QA-D07); o texto de `room={roomId}` foi corrigido.
>
> v1.2.2 (S3: card do quarto, tour, comparação, lista equivalente, resumo; S2: busca e filtros; acréscimos compatíveis sobre a v1.0.0 congelada na F2) · formato do prompt 02. Tokens = nomes do C1 (`contracts/design-tokens/base.tokens.json`). Chaves i18n = `i18n-s1.md`.
> Breakpoints: `sm` < 768, `md` 768–1023, `lg` ≥ 1024, `xl` ≥ 1440. Alvo de toque mínimo `size.touch-min` (44 px) em tudo que é clicável.
> Estados comuns a todo controle (não repetidos abaixo, salvo exceção): **hover** = fundo um passo mais escuro ou sublinhado (só com ponteiro fino); **focus** = `shadow.focus` (`shadow.focus-on-dark` sobre `color.surface.scene` ou `brand.primary`), só com `:focus-visible`; **pressed** = mesmo visual do hover + `motion.fast`; **disabled** = `aria-disabled="true"`, texto `color.text.secondary`, sem opacidade abaixo de 4,5:1 e com motivo explicado (tooltip/descrição); **loading** = spinner 20 px no lugar do ícone, rótulo mantido, `aria-busy="true"`; **error** = descrito por componente.
> Com `prefers-reduced-motion`, toda transição usa `motion.reduced` / `motion.reduced-fade`.

Índice: [Button](#button) · [AppHeader](#appheader) · [LanguageSwitcher](#languageswitcher) · [SearchSummary](#searchsummary) · [ViewModeSwitch](#viewmodeswitch) · [PlaceChips](#placechips) · [FloorSelector](#floorselector) · [FloorPlan2D](#floorplan2d) · [RoomMarker](#roommarker) · [SceneViewport](#sceneviewport) · [SceneControls](#scenecontrols) · [RoomStateLegend](#roomstatelegend) · [SelectionActionBar](#selectionactionbar) · [CategoryListItem](#categorylistitem) · [StatusBanner](#statusbanner) · [StateView](#stateview) · [Skeleton e LoadProgress](#skeleton-e-loadprogress) · S2: [StaySearchForm](#staysearchform) · [GuestPicker](#guestpicker) · [FilterPanel](#filterpanel) · [ActiveFilters](#activefilters) · [Estados da busca](#estados-da-busca) · S4: [BookingSummary](#bookingsummary) · [ShareSheet](#sharesheet) · [ReturnBanner](#returnbanner) · [Prévia Open Graph](#prévia-open-graph) · S3: [RoomCard](#roomcard) · [RoomTour](#roomtour) · [CompareTray](#comparetray) · [CompareView](#compareview) · [Lista equivalente](#lista-equivalente) · [BookingSummary](#bookingsummary)

---

## Button
- Objetivo: ação única e clara; base de todos os botões das telas.
- Anatomia: contêiner, ícone opcional (20 px, à esquerda), rótulo, linha secundária opcional (só `cta` na barra de ação).
- Variantes: `cta` (fundo `color.action.cta`, texto `color.text.on-dark`; **uma por tela**), `primary` (fundo `color.action.primary`), `secondary` (contorno 1,5 px `color.brand.primary`, fundo `color.surface.raised`, texto `color.brand.primary`), `link` (texto `color.text.link`, sublinhado), `icon` (44×44, círculo, fundo `color.surface.raised`, ícone ou código em `color.text.primary`, contorno `color.border.control` só decorativo). Tamanhos: `md` 48 px (`size.control`), `sm` 44 px.
- Estados: default, hover (`cta` → `color.action.cta-hover`; `primary` → L−0,06 do primary efetivo), focus, pressed (= hover), disabled, loading. Sem estado de erro próprio.
- Tokens usados: `color.action.cta`, `color.action.cta-hover`, `color.action.primary`, `color.brand.primary`, `color.text.on-dark`, `color.text.link`, `color.text.primary` (ícone de `icon`), `color.surface.raised`, `color.border.control`, `typography.button`, `radius.md` × `radius.scale` (icon: `radius.pill`), `size.control`, `size.touch-min`, `shadow.focus`, `motion.fast`.
- Comportamento responsivo: largura total em `sm` quando é a ação principal de um StateView; largura do conteúdo nos demais.
- Acessibilidade: `<button>` (ou `<a>` quando navega); `icon` exige `aria-label`; contraste do texto 5,36:1 (cta), 7,07:1 (cta-hover), 12,47:1 (primary padrão). Teclado: Enter/Espaço.
- Conteúdo: rótulo ≤ 28 caracteres (pt-BR; es/en podem crescer 30%, o botão quebra em 2 linhas, nunca trunca). Verbo no início.
- Interação com o 3D: nenhuma direta.

## AppHeader
- Objetivo: identificar o resort (marca do tenant) e dar acesso a idioma e compartilhar.
- Anatomia: logo do tenant (ou nome em `typography.title-1` com `font.display` se não houver logo), LanguageSwitcher, Button `icon` "Compartilhar"; em `lg`: SearchSummary no centro e link "Ver em lista" (`list.open`) à direita.
- Variantes: `mobile` (56 px), `desktop` (72 px).
- Estados: default; durante carregamento do tenant mostra só o nome em texto (nunca o logo de outro tenant); erro de logo → nome em texto.
- Tokens usados: `color.surface.raised`, `color.border.subtle` (linha inferior 1 px), `font.display`, `typography.title-1`, `space.4`, `space.6`.
- Comportamento responsivo: `sm/md` logo + 2 ícones; `lg+` adiciona SearchSummary e "Ver em lista".
- Acessibilidade: `<header>`; logo `<img alt={logo.alt}>` dentro de link para `/{slug}` (volta à visão geral); "Compartilhar" com `aria-label` (`header.share`). Compartilhar em S1 usa `navigator.share` com a URL atual; sem suporte, copia a URL e anuncia `header.linkCopied` em `aria-live`. A pré-visualização Open Graph e WhatsApp são de S4.
- Conteúdo: `header.share`, `header.linkCopied`; `logo.alt` vem do tema (≤ 80).
- Interação com o 3D: clique no logo → `focus({ kind: 'home' }, { animate })`.

## LanguageSwitcher
- Objetivo: trocar entre pt-BR, es e en sem perder o estado.
- Anatomia: botão `icon` com o código (PT/ES/EN) → menu com os três idiomas escritos no próprio idioma.
- Variantes: única.
- Estados: default, hover, focus, pressed, aberto (menu com `shadow.card`).
- Tokens usados: `typography.label`, `color.text.primary` (código do idioma e itens), `color.surface.raised`, `color.border.control`, `radius.md`, `shadow.card`.
- Comportamento responsivo: igual em todos os breakpoints.
- Acessibilidade: botão com `aria-haspopup="menu"`, `aria-expanded`, `aria-label` = `header.language` + idioma atual; itens `menuitemradio` com `lang` correto; Esc fecha e devolve o foco. Troca o parâmetro `lang` na URL e o `Accept-Language` das chamadas C3; atualiza `<html lang>`.
- Conteúdo: `header.language`, `language.ptBR`, `language.es`, `language.en`.
- Interação com o 3D: rótulos de POI são relidos do manifesto (`label[lang]`); sem chamada à porta além de reatribuir rótulos.

## SearchSummary
- Objetivo: mostrar datas e ocupação atuais e levar à busca.
- Anatomia: ícone calendário, linha 1 datas + noites (`typography.label` 700), linha 2 ocupação com idade de cada criança (`typography.small`, `color.text.secondary`), Button `secondary sm` "Alterar". Desktop: dois campos ("Datas", "Hóspedes") + Button `primary` "Atualizar".
- Variantes: `compact` (sm/md), `fields` (lg+), `empty` (sem datas: "Escolha as datas" + "Escolher datas").
- Estados: default, hover/focus do botão; loading = texto mantido + LoadProgress da página. Erro de parâmetros inválidos na URL: ignora os parâmetros, cai em `empty` e anuncia `search.invalidParams`.
- Tokens usados: `color.surface.raised`, `color.border.subtle`, `radius.lg`, `typography.label`, `typography.small`, `color.text.secondary`, `space.3`, `space.4`.
- Comportamento responsivo: `compact` fica logo abaixo do AppHeader e não é fixo; `fields` vai para o AppHeader.
- Acessibilidade: região `aria-label` = `search.summary.label`; o texto inteiro é lido antes do botão ("Alterar busca: 12 a 15 de março, 3 noites, 2 adultos, 1 criança de 6 anos").
- Conteúdo: `search.summary.*`. Datas abreviadas na tela, por extenso no rótulo acessível.
- Interação com o 3D: nenhuma. **Ativo desde a S2:** "Alterar" / "Escolher datas" abrem o StaySearchForm.

## ViewModeSwitch
- Objetivo: alternar Planta, 3D e Lista sem perder seleção e andar.
- Anatomia: controle segmentado com 3 opções (ícone + rótulo); indicador deslizante.
- Variantes: `three` (sm/md: Planta, 3D, Lista); `two` (lg+: 3D, Planta 2D; a Lista vai para o link "Ver em lista" do header).
- Estados: default, hover, focus, pressed, selecionado (fundo `color.action.primary`, texto `color.text.on-dark`), **3D carregando** (ícone vira progresso circular com `{percent}`), **3D indisponível** (sem WebGL/erro: `aria-disabled`, ícone com ×, descrição `state.noWebgl.short`).
- Tokens usados: `color.surface.raised`, `color.action.primary`, `color.text.on-dark`, `color.text.primary`, `radius.pill`, `typography.label`, `size.touch-min`, `motion.base`.
- Comportamento responsivo: largura total em sm/md; compacto no canto superior esquerdo da área de cena em lg+.
- Acessibilidade: `role="radiogroup"` com `role="radio"` e `aria-checked`; setas mudam a opção; a opção vira o parâmetro `view` na URL (`plan|3d|list`).
- Conteúdo: `view.plan`, `view.3d`, `view.list`, `view.label`, `view.3dLoading`.
- Interação com o 3D: escolher 3D pela 1ª vez → `load(manifest, { quality })` (qualidade `low` em sm, `medium` em md, `high` em lg+ com GPU ok; `low` com rede lenta). Ao trocar de modo, o mesmo `setRoomStates(states)` é reaplicado à implementação ativa (`ThreeSceneController` ou `Plan2DSceneController`).

## PlaceChips
- Objetivo: navegação guiada por destinos (blocos e POIs), sem voo livre.
- Anatomia: chip "Visão geral" (ícone casa, sempre primeiro), chips de bloco (`label` do manifesto), chips de POI (ícone do tipo + `label[lang]`).
- Variantes: `onLight` (sobre `surface.base`, T1), `onScene` (sobre `surface.scene`, T2).
- Estados: default (contorno `color.border.control`, fundo `surface.raised`), hover, focus (`shadow.focus` / `shadow.focus-on-dark`), selecionado (fundo `action.primary` + texto branco; em `onScene`, fundo branco + texto `brand.primary`); ícone e rótulo do chip não selecionado em `color.text.primary`, disabled não existe (POI sem viewpoint não aparece).
- Tokens usados: `radius.pill`, `typography.label`, `color.surface.raised`, `color.action.primary`, `color.border.control`, `size.touch-min`, `space.2`.
- Comportamento responsivo: rolagem horizontal com scroll-snap em sm/md (último chip parcialmente visível como pista); quebra em linhas no topo da cena em lg+.
- Acessibilidade: `<nav aria-label={place.navLabel}>` com botões `aria-pressed`; a mudança de foco da câmera é anunciada (`place.focused`).
- Conteúdo: `place.home`, `place.navLabel`, `place.focused`; rótulos vêm do manifesto C5 (≤ 22 caracteres; acima disso o chip trunca com reticências e o texto completo vai no `aria-label`).
- Interação com o 3D: bloco → `focus({ kind: 'building', id })`; POI → `focus({ kind: 'poi', id })`; Visão geral → `focus({ kind: 'home' })`; sempre `{ animate: !reducedMotion }`. Na planta 2D: bloco troca a planta exibida; POI seleciona o bloco mais próximo e destaca o POI no rodapé da planta.

## FloorSelector
- Objetivo: escolher o andar do bloco na planta 2D.
- Anatomia: grupo de botões circulares 44 px, um por `floors[].level` do C5: `level` 0 = térreo (T); `level` ≥ 1 = 1º, 2º, 3º… (o número é o próprio `level`).
- Variantes: única.
- Estados: default, hover, focus, selecionado (fundo `action.primary`), andar sem quartos livres (número com ponto indicador `color.3d.unavailable.ring` + descrição `floor.noneAvailable`; continua clicável).
- Tokens usados: `radius.pill`, `typography.label`, `color.action.primary`, `color.surface.raised`, `color.border.control`.
- Comportamento responsivo: no cabeçalho do card da planta, à direita; em lg+ igual.
- Acessibilidade: `radiogroup` com rótulo `floor.label`; itens com nome por extenso (`floor.ground` para `level` 0; `floor.level` "Nº andar" para `level` ≥ 1).
- Conteúdo: `floor.*`.
- Interação com o 3D: na planta, troca o SVG (`plan2d.url`); no 3D, sem efeito (andar não é destino de câmera em S1).

## FloorPlan2D
- Objetivo: mostrar os quartos de um andar com estado e preço; padrão no celular.
- Anatomia: cabeçalho (sobretítulo "BLOCO A" `typography.eyebrow`, título "{andar} · {vista}" `typography.title-2`, FloorSelector), POIs de borda (ex.: "Piscina e parque aquático" com ícone), grade de RoomMarker gerada a partir das formas SVG do C5 (`plan2dShapeId`), elementos não clicáveis (corredor, elevador) em `color.surface.sunken`.
- Variantes: `card` (sm/md, dentro de `surface.raised`), `canvas` (lg+, ocupa a área da cena).
- Estados: default, loading (Skeleton da grade), vazio (andar sem quartos livres → mensagem `state.emptyFloor`), erro de SVG (mostra a mesma informação como lista curta do andar + `state.planError`).
- Tokens usados: `color.surface.raised`, `color.surface.sunken`, `color.text.eyebrow`, `typography.eyebrow`, `typography.title-2`, `radius.lg`, `space.3`, `space.4`.
- Comportamento responsivo: a grade mantém a proporção do SVG; se o andar não couber em 358 px, permite pan horizontal (sem zoom por pinça abaixo de 1×); marcadores nunca menores que `size.marker-min`.
- Acessibilidade: `role="group"` com `aria-label` = bloco + andar; marcadores em ordem de leitura do SVG; setas movem o foco entre quartos vizinhos (roving tabindex), Enter seleciona; elementos não clicáveis são `aria-hidden`.
- Conteúdo: `plan.*`; nomes de bloco e POI vêm do C5.
- Interação com o 3D: é a superfície do `Plan2DSceneController`; clique em quarto → handler de `onRoomPicked(roomId)`; recebe `setRoomStates`.

## RoomMarker
- Objetivo: um quarto na planta 2D (bloco) ou no 3D (rótulo flutuante), com estado legível sem cor.
- Anatomia: número do quarto, preço/noite (ou "Esgotado"), glifo de estado (✓, selo 1–3, ×), contorno.
- Variantes: `tile` (2D, mínimo 44×44, padrão 72×64), `label` (3D, pílula "A202 · R$ …", altura 32 px visual com área de toque 44 px).
- Estados: os cinco do C6 (`available`, `selected`, `compared`, `dimmed`, `unavailable`) × default/hover/focus/pressed. Hover/pressed: contorno +1 px. `dimmed` **nunca mostra preço** (nem no marcador nem no rótulo acessível): é a pista não cromática que o separa de `available`. `dimmed` e `unavailable` continuam focáveis e clicáveis (abrem o quarto com aviso), nunca `disabled`. Loading: preço vira barra skeleton; número permanece.
- Tokens usados: `color.3d.<estado>.fill|ring|text`, `typography.marker`, `radius.sm` × scale (tile) / `radius.pill` (label), `size.marker-min`, `shadow.focus` / `shadow.focus-on-dark`, `motion.fast`. Contornos: 2 px; `unavailable` tracejado 2 px (4/3).
- Comportamento responsivo: `tile` com o preço em segunda linha; se o tile tiver < 64 px de largura, o preço some e o estado `available` passa a ter a pista "contorno + ponto" (documentado na legenda como "toque para ver o preço"). `label` 3D esconde o preço quando a câmera está na visão geral e mostra ao focar o bloco (evita poluição).
- Acessibilidade: `<button>` com `aria-label` de `room.a11y.<estado>` e `aria-pressed` para `selected`; no 3D, os rótulos são botões DOM sobrepostos ao canvas (não pick só por raycast), para teclado e leitor de tela.
- Conteúdo: `room.a11y.*`, `room.soldOut`, `room.pricePerNight`. Número ≤ 6 caracteres; preço formatado em BRL, sem centavos.
- Interação com o 3D: clique/Enter → `onRoomPicked(roomId)` → a UI calcula os estados e chama `setRoomStates` (o selecionado vira `selected`, o anterior volta ao estado de filtro) e `focus({ kind: 'room', id: roomId }, { animate })`.

## SceneViewport
- Objetivo: área da cena 3D com rótulos, chips e controles; dona do ciclo de vida do `SceneController`.
- Anatomia: canvas WebGL (fundo `color.surface.scene`), camada DOM de RoomMarker `label` e rótulos de POI, PlaceChips no topo, ViewModeSwitch, SceneControls à direita, RoomStateLegend embaixo à esquerda, "Próximo quarto disponível" embaixo à direita em lg+ e no canto superior esquerdo abaixo de 1024 px (S1-QA-D06: embaixo ele cobriria rótulos e barra de ação).
- Variantes: `desktop` (lg+, padrão), `mobile` (sm/md, sob demanda, T3).
- Estados: loading (planta segue visível; progresso no ViewModeSwitch), pronto (anuncia `state.sceneReady`), erro (volta à planta + StatusBanner `sceneError`), sem WebGL (não monta; StatusBanner `noWebgl`), contexto WebGL perdido (mesmo tratamento do erro).
- Tokens usados: `color.surface.scene`, `color.text.on-dark`, `radius.lg`, `motion.camera`, `motion.reduced`.
- Comportamento responsivo: lg+ ocupa a coluna central; sm/md ocupa a área da planta (altura = viewport − header − SearchSummary − barra de ação).
- Acessibilidade: o canvas é `aria-hidden`; toda informação está na camada DOM e na Lista. Gestos: arrastar orbita dentro de `camera.limits` do C5; rolagem da página não é capturada sem foco na cena (em sm, um dedo rola a página; dois dedos orbitam).
- Conteúdo: `scene.*`.
- Interação com o 3D: `load(manifest, { quality })` ao montar; `setReducedMotion(matchMedia('(prefers-reduced-motion: reduce)').matches)` e a cada mudança; `dispose()` ao sair do modo 3D ou desmontar. Eventos C9: `scene_loaded`, `poi_focused`, `room_viewed`, `webgl_unavailable`.

## SceneControls
- Objetivo: controles limitados de câmera e saídas rápidas.
- Anatomia: Button `icon` "+" e "−" (zoom dentro dos limites), Button `icon` casa "Visão geral" (ícones em `color.text.primary`), Button `secondary` "Próximo quarto disponível" com seta.
- Variantes: `onScene` (branco sobre `surface.scene`).
- Estados: comuns; "+"/"−" ficam `aria-disabled` no limite de zoom; "Próximo quarto disponível" fica oculto quando não há quarto `available` e mostra `state.noneAvailableShort` no lugar.
- Tokens usados: `color.surface.raised`, `color.text.primary` (ícones), `color.brand.primary` (texto do `secondary`), `shadow.card`, `shadow.focus-on-dark`, `size.touch-min`.
- Comportamento responsivo: zoom e casa em coluna vertical à direita em todos. "Próximo quarto disponível" fica embaixo à direita em lg+ e no canto superior esquerdo abaixo de 1024 px (S1-QA-D06, aceito); em sm vira ícone + texto curto (`scene.nextShort`).
- Acessibilidade: botões com `aria-label`; atalhos de teclado com a cena focada: `+`/`-` zoom, `H` visão geral, `N` próximo disponível (listados em `scene.shortcuts`).
- Conteúdo: `scene.zoomIn`, `scene.zoomOut`, `place.home`, `scene.next`, `scene.nextShort`.
- Interação com o 3D: casa → `focus({ kind: 'home' })`; próximo → UI escolhe o próximo `available` (ordem: mesmo bloco, andar, número) e chama `focus({ kind: 'room', id })` + `setRoomStates` com ele `selected`. Zoom: o Frontend estende a porta C6 ou usa `focus` com distância; **pedido de mudança ao C6** registrado no relatório (zoom não existe na porta v0).

## RoomStateLegend
- Objetivo: explicar os cinco estados com os mesmos glifos dos marcadores.
- Anatomia: cinco itens (mini-marcador + rótulo): Disponível (R$), Selecionado (✓), Comparando (1), Fora do filtro (–), Indisponível (×).
- Variantes: `inline` (abaixo da planta, quebra em 2 linhas), `panel` (sobre a cena, fundo `surface.raised` 94%).
- Estados: estática. Em S1 os itens "Comparando" e "Fora do filtro" aparecem mesmo sem uso, para consistência entre fatias.
- Tokens usados: `color.3d.*`, `typography.small`, `radius.md`, `space.2`.
- Comportamento responsivo: `inline` em sm/md; `panel` em lg+.
- Acessibilidade: `<ul aria-label={legend.label}>`; glifos `aria-hidden`, o texto basta.
- Conteúdo: `legend.*` (≤ 16 caracteres por item).
- Interação com o 3D: nenhuma.

## SelectionActionBar
- Objetivo: manter a ação principal sempre ao alcance do polegar.
- Anatomia: Button `secondary` "Filtros" com contador (`filters.open`; abre o FilterPanel em folha) + Button `cta` (fundo `color.action.cta`, nunca `primary`/`brand.primary`) com duas linhas: "Ver {quarto} · {preço}/noite" e "{total} no total".
- Variantes: `withFilters` (padrão desde a S2), `ctaOnly` (S1). Com preço `stale`, a linha 2 acrescenta `state.offline.priceMayChange`.
- Estados: sem seleção (cta "Ver quartos disponíveis" rola até a planta/lista — S1), com seleção (cta com quarto e preço), loading de preço (linha 2 vira skeleton), sem datas (barra oculta, ver E0).
- Tokens usados: `color.surface.raised`, `color.border.subtle`, `color.action.cta`, `color.text.on-dark`, `typography.button`, `typography.small`, `space.4`, `shadow.sheet`.
- Comportamento responsivo: fixa no rodapé em sm/md com `padding-bottom: env(safe-area-inset-bottom)`; não existe em lg+ (ação fica no painel do quarto).
- Acessibilidade: `<div role="region" aria-label={actionBar.label}>`; o conteúdo do cta muda com `aria-live="polite"` só quando a seleção muda.
- Conteúdo: `actionBar.*`; total = preço × noites vindo do C3 (o Frontend não calcula preço).
- Interação com o 3D: nenhuma direta; o cta abre o card do quarto (**S3**). Até S3 o cta com seleção rola a Lista até a categoria do quarto.

## CategoryListItem
- Objetivo: versão em lista, equivalente em conteúdo ao 3D/2D ("Ver em lista").
- Anatomia: foto (ou placeholder `surface.placeholder` com legenda), nome da categoria (`typography.title-2`), linha de atributos (vista · andar · POI mais próximo com minutos), preço/noite (`typography.price`) + total, "{n} quartos livres", link "Ver na planta".
- Variantes: `card` (único). Cabeçalho da lista: contagem "{n} quartos em {k} categorias" + ordenação "Menor preço" (fixa; o seletor de ordem saiu da S2 e fica para depois). Com filtros: `list.matching` por categoria; categorias sem quarto que atenda vão para o fim com `list.outsideFilters` (texto, não só cor), e `occupancy-exceeded` mostra `list.occupancyExceeded`.
- Estados: default, hover (sombra `shadow.card`), focus, loading (Skeleton), sem quartos livres na categoria (preço some, "Esgotado nessas datas", item vai para o fim).
- Tokens usados: `color.surface.raised`, `radius.lg`, `typography.title-2`, `typography.price`, `typography.small`, `color.text.secondary`, `space.4`.
- Comportamento responsivo: 1 coluna em sm/md; 2 colunas em lg; 3 em xl.
- Acessibilidade: `<ul>` de `<li><article>`; título é `<h3>`; foto com `alt` do C3 ou vazio se decorativa; "Ver na planta" leva para `view=plan` no bloco/andar do primeiro quarto livre e foca o marcador.
- Conteúdo: `list.*`; nomes de categoria e atributos vêm do C3/C5 (nome ≤ 32 caracteres).
- Interação com o 3D: "Ver na planta" → muda `view` e chama `focus({ kind: 'room', id })` na implementação ativa. Evento C9 `fallback_list_opened` ao abrir a lista.

## StatusBanner
- Objetivo: aviso não bloqueante sobre o estado do sistema (rede lenta, sem WebGL, offline, sem datas, erro do 3D).
- Anatomia: ícone 20 px, texto com início em negrito opcional, ação opcional (Button `link`), fechar opcional.
- Variantes: `info` (`feedback.info-*`), `warn` (`feedback.warn-*`).
- Estados: visível, dispensado (guarda na sessão; "sem WebGL" e "offline" não podem ser dispensados).
- Tokens usados: `color.feedback.info-bg|border|text`, `color.feedback.warn-bg|border|text`, `typography.small`, `radius.md`, `space.3`.
- Comportamento responsivo: largura do conteúdo; em lg+ fica no topo da área central.
- Acessibilidade: `role="status"` (info) ou `role="alert"` só para offline e erro do 3D; ícone `aria-hidden`.
- Conteúdo: `state.slow.*`, `state.noWebgl.*`, `state.offline.*`, `state.noDates.*`, `state.sceneError.*` (≤ 140 caracteres).
- Interação com o 3D: "Tentar o 3D de novo" → `dispose()` e novo `load(...)` com `quality: 'low'`.

## StateView
- Objetivo: estado de página inteira quando não há o que explorar (sem disponibilidade, erro do motor, resort não encontrado).
- Anatomia: ícone em quadrado 56 px, título (`typography.title-1`), texto, conteúdo opcional (datas alternativas como cards clicáveis), ação principal (Button `primary`), ação secundária (Button `secondary`), rodapé técnico opcional (código do erro).
- Variantes: `noAvailability`, `engineError`, `notFound`.
- Estados: default; ação principal em loading ao tentar de novo; nova falha mantém a tela e atualiza o código.
- Tokens usados: `typography.title-1`, `typography.body`, `typography.small`, `color.text.primary`, `color.text.secondary`, `color.surface.raised`, `radius.lg`, `space.4`, `space.6`.
- Comportamento responsivo: coluna única de até 480 px, centralizada em lg+.
- Acessibilidade: o título recebe o foco ao aparecer (`tabIndex=-1`) e é `<h1>`; datas alternativas são links que reescrevem `checkIn`/`checkOut` na URL.
- Conteúdo: `state.noAvailability.*`, `state.engineError.*`, `state.notFound.*`. Ações de WhatsApp só aparecem se o tenant tiver o número cadastrado (dado do C3; `[A_PREENCHER]` no resort fictício).
- Interação com o 3D: nenhuma (a cena não é montada; em `noAvailability`, "Ver a planta mesmo assim" monta a planta com todos `unavailable`).

## Skeleton e LoadProgress
- Objetivo: mostrar que algo está carregando sem saltos de layout.
- Anatomia: Skeleton = blocos `surface.placeholder` no formato final (grade da planta, cards da lista, chip); LoadProgress = barra 4 px `feedback.focus-ring` sobre `border.subtle` (3,15:1, no audit) + legenda.
- Variantes: `skeleton-plan`, `skeleton-list`, `progress-bar` (determinado quando há `bytes` no manifesto, indeterminado sem), `progress-ring` (dentro do ViewModeSwitch).
- Estados: oculto (< 300 ms), visível, concluído (some com `motion.base` ou `motion.reduced-fade`).
- Tokens usados: `color.surface.placeholder`, `color.feedback.focus-ring`, `color.border.subtle`, `typography.small`, `radius.sm`, `motion.base`.
- Comportamento responsivo: segue o componente que substitui.
- Acessibilidade: contêiner com `aria-busy="true"`; legenda em `role="status"`; barra com `role="progressbar"` e `aria-valuenow` quando determinada. Sem animação de brilho com reduced motion.
- Conteúdo: `state.loading.*`.
- Interação com o 3D: progresso vem do `load()` (o Frontend expõe progresso no adaptador; **pedido de mudança ao C6**: callback `onProgress` em `load`).

---

# S2 · Busca e filtros

## Regras comuns
- Fonte do estado: a URL. Datas e ocupação como na S1 (`checkIn`, `checkOut`, `adults`, `childrenAges`). Filtros, listas separadas por vírgula e ausentes quando vazios: `category` (ids; um só id continua válido), `roomView` (`lake,pool,garden,forest`; `view` já é o modo de visualização), `near` (ids de POI), `board`, `floors` (0 = térreo; `floor` é o andar exibido na planta), `accessible=1`, `pet=1`, `priceMin`, `priceMax` (reais inteiros; o Frontend envia centavos).
- Filtros disponíveis = `StayFilters` do C3, todos e só eles: `categoryIds`, `views`, `near`, `boardTypes`, `accessible`, `petFriendly`, `floors`, `priceRange`. Entre grupos vale E; dentro de categoria, vista, regime e andar vale OU; em `near` vale E (perto de todos os escolhidos).
- Um único mapa `roomId → estado` alimenta 3D, planta e lista: `!available` → `unavailable`; `available && !matchesFilters` → `dimmed` (sem preço); senão `available`; o quarto escolhido → `selected`. Filtro nunca remove quarto nem move a câmera. Selecionado que sai do filtro continua `selected` e mostra `legend.dimmed`.
- Contagem = soma de `categories[].matchingRooms`. O C3 não traz contagem por opção: não exibir números ao lado das opções.
- Sem datas (E0): a busca por filtros não é feita; o botão "Filtros" fica `aria-disabled` com `filters.needDates`.

## StaySearchForm
- Objetivo: informar datas e ocupação (com a idade de cada criança) em poucos toques.
- Anatomia: título `search.form.title`, campos "Entrada" e "Saída" (`<input type="date">` nativos; sem calendário próprio), noites calculadas, GuestPicker, Button `cta` `search.form.submit`.
- Variantes: `sheet` (sm/md: folha inferior de altura total, fechar no topo, botão fixo no rodapé), `popover` (lg+: painel abaixo do AppHeader, 480 px; usa Button `primary`).
- Estados: default, focus, error por campo, loading (botão com spinner até a resposta), disabled não existe (o botão valida ao enviar).
- Validação (mesmos limites do C3): entrada ≥ hoje no fuso do resort (`min` no campo), saída > entrada, até 30 noites, idade de cada criança preenchida. Erros do C3 400 são ligados ao campo pelo `pointer`; sem campo correspondente, `search.error.generic`.
- Tokens: `color.surface.raised`, `color.surface.scrim`, `color.border.control`, `color.text.primary`, `color.feedback.warn-text|warn-border` (erro, com ícone), `radius.lg`, `shadow.sheet`, `size.control`, `space.4`, `motion.base`.
- Acessibilidade: `role="dialog"` com `aria-modal`, rótulo pelo título, foco preso, Esc fecha e devolve o foco ao botão de origem; erros com `aria-describedby` + `aria-invalid`, foco no primeiro campo inválido.
- Conteúdo: `search.form.*`, `search.error.*`.
- Interação com o 3D: nenhuma direta; ao enviar, a URL muda e os estados são reaplicados.

## GuestPicker
- Objetivo: adultos, crianças e idades.
- Anatomia: linha "Adultos" e linha "Crianças" (`search.form.childrenHint`) com stepper (− valor +, botões `icon` 44 px); abaixo, um `<select>` de idade por criança.
- Limites: adultos 1–10 (padrão 2), crianças 0–6, idade 0–17 sem valor pré-selecionado.
- Estados: "−"/"+" `aria-disabled` no limite; select com erro `search.error.childAge`.
- Tokens: `typography.label`, `typography.body`, `size.touch-min`, `color.border.control`, `radius.md`, `space.3`.
- Acessibilidade: `<fieldset>`; botões com `search.form.add`/`remove`; valor anunciado em `aria-live="polite"`; remover criança tira o último select.
- Conteúdo: `search.form.adults|children|childAge*`.
- Interação com o 3D: nenhuma.

## FilterPanel
- Objetivo: acender e esmaecer quartos, mostrando quantos atendem.
- Anatomia (ordem, família primeiro): Preço por noite (dois campos numéricos) · Perto de (chips de POI do C3, com `filters.nearHint` usando `nearThresholdMinutes`; parque aquático, kids club e piscina primeiro) · Necessidades (acessível, pet) · Andar · Vista · Regime · Categoria. Rodapé: contagem + "Limpar filtros".
- Opções vindas dos dados: categorias, POIs e vistas do `PublicResort`; andares do manifesto; regimes = união de `categories[].boardTypes` (grupo oculto se `bookingEngine.boardTypesSupported` for falso). Grupo com menos de 2 opções some (exceto "Perto de" e Necessidades).
- Variantes: `sheet` (sm/md): rascunho local; o botão `cta` `filters.apply` mostra a contagem do rascunho e só ele grava na URL; fechar descarta; "Limpar" limpa o rascunho. `side` (lg+): coluna esquerda de 320 px, aplica na hora (preço ao sair do campo ou Enter), contagem `filters.count` no topo, sem botão aplicar. Abaixo de 1280 px, o `side` fica oculto enquanto o RoomCard estiver aberto; ao fechar o card, volta.
- Contagem ao vivo: nova busca C3 300 ms após a última mudança, cancelando a anterior; enquanto carrega mantém o número antigo com `filters.counting` para leitor de tela e spinner; falha: some o número, o botão vira `filters.title` e continua aplicando.
- Estados: default, chip hover/focus/selecionado (como PlaceChips, `aria-pressed`, com ✓ além da cor), zero resultados (`filters.apply` com 0 fica `aria-disabled` + `filters.zeroHint`), erro `filters.priceInverted`, sem datas `filters.needDates`.
- Tokens: `color.surface.raised`, `color.action.primary`, `color.action.cta`, `color.border.control`, `color.border.subtle`, `radius.pill`, `radius.lg`, `shadow.sheet`, `typography.title-2`, `typography.label`, `size.touch-min`, `space.2`, `space.4`.
- Acessibilidade: folha como dialog (mesmas regras do StaySearchForm); coluna como `<aside aria-label={filters.title}>`; cada grupo é `<fieldset>` com `<legend>`; contagem em `role="status"`.
- Conteúdo: `filters.*`, `viewType.*`, `boardType.*`.
- Interação com o 3D: ao aplicar, `setRoomStates` na implementação ativa; sem `focus`.

## ActiveFilters
- Objetivo: ver e tirar filtros sem abrir o painel (inclusive os que vieram de link).
- Anatomia: chips com × (um por valor) + "Limpar filtros"; acima da planta/lista (sm/md, rolagem horizontal) e no topo da área central (lg+). Oculto sem filtros. Com o RoomCard aberto abaixo de 1280 px, os chips continuam visíveis enquanto o FilterPanel `side` está oculto.
- Estados: default, hover, focus, pressed. Tokens: os de PlaceChips.
- Acessibilidade: botões com `filters.removeA11y`; ao remover, o foco vai ao próximo chip (ou ao botão Filtros).
- Conteúdo: `filters.*`, `viewType.*`, `boardType.*`; categoria e POI vêm do C3.
- Interação com o 3D: igual ao FilterPanel.

## Estados da busca
| Estado | Condição | Apresentação |
|---|---|---|
| Atualizando | nova busca com resultado anterior na tela | mantém quartos e preços, LoadProgress + `state.loading.results`, sem skeleton |
| Vazio por filtros | há `available`, nenhum `matchesFilters` | planta/3D com tudo `dimmed`; faixa info `state.noMatch.*` + "Limpar filtros"; a lista usa o mesmo texto no topo |
| Sem disponibilidade | nenhum quarto `available` e há categoria `sold-out` | StateView `noAvailability`: ação "Mudar datas", "Ver a planta mesmo assim". O C3 não devolve datas alternativas: o bloco fica oculto |
| Grupo grande demais | todas as categorias `occupancy-exceeded` | StateView `state.occupancyExceeded.*`, ação "Alterar busca" |
| `stale` | `stale: true` | StatusBanner `warn` não dispensável `state.stale.text` (`{dates}` = data e hora de `quotedAt` no idioma do hóspede) + "Atualizar preços"; preços com `state.offline.priceMayChange` onde houver linha para isso (barra de ação, lista) |
| Erro do motor | 502, 503 `booking-engine-unavailable`, 504 | StateView `engineError`; filtros e datas ficam na URL |
| Serviço fora | 503 `service-unavailable` | StateView `state.serviceError.*` com `state.engineError.retry` |
| Parâmetros inválidos | URL ou 400 | filtro desconhecido é ignorado; datas inválidas seguem `search.invalidParams` |

---

# S3 · Decidir

## Regras comuns da S3
- Dados: `GET /v1/resorts/{slug}/rooms/{roomId}` (`RoomDetail`) + `categories[]` e `pois[]` do `PublicResort` (nome, capacidade, regimes) + preços da busca ativa (`categories[].offers[]` da categoria do quarto). O Frontend não calcula preço; a única conta é a diferença entre dois valores do C3, na comparação.
- URL: `room={número}` (o número do quarto, ex.: `A-101`; convenção desde a S1) abre o card; `compare={roomId,roomId,roomId}` guarda a comparação (ordem = posição 1–3; ids desconhecidos e o 4º em diante são ignorados). Abrir tour ou tabela não cria parâmetro.
- Campo opcional ausente (`areaM2`, `accessible`, `petFriendly`, `photos`, `tourUrl`, POI sem minutos): a linha some; na comparação a célula mostra `compare.notInformed`. Nada é inventado; sem foto, placeholder `surface.placeholder` + `list.photoPlaceholder`.

## RoomCard
- Objetivo: tudo para decidir sobre um quarto.
- Anatomia, na ordem: cabeçalho (`roomCard.title`, categoria, "×") · foto principal com miniaturas e botão "Ver o tour" · preço por noite (`typography.price`) + total da estadia + `roomCard.nights` · seletor de regime (rádios, um por `offers[]`; com um só, texto) · fatos (capacidade, m², vista, andar, acessível, pet) · "Distâncias a pé" (todos os POIs de `walkingMinutes`, do mais perto ao mais longe, `plan.walkTo`) · descrição da categoria · ações: `cta` `roomCard.book` (abre BookingSummary), "Comparar", "Ver na planta".
- Variantes: `sheet` (sm/md: folha quase de altura total, preço e `cta` fixos no rodapé); `panel` (lg+: coluna direita de 360 px; de 1024 a 1439 px a página reserva esses 360 px, sem sobrepor o conteúdo; em xl (≥ 1440) fica ao lado).
- Estados: loading (Skeleton na forma do card; o preço já conhecido da busca aparece na hora); erro de detalhe (`roomCard.error` + `state.engineError.retry`); 404 (`roomCard.notFound`, remove `room` da URL); sem datas (`state.noDates.*` no lugar do preço, `cta` oculto; o toque no quarto na planta ou no 3D ainda abre o card); esgotado (`roomCard.soldOut`, sem `cta`, ação "Próximo quarto disponível"); fora dos filtros (chip `legend.dimmed`, continua reservável); `stale` (`state.offline.priceMayChange` junto ao preço).
- Tokens: `color.surface.raised`, `color.border.subtle`, `color.action.cta`, `radius.lg`, `shadow.sheet`, `typography.title-2`, `typography.price`, `typography.small`, `color.text.secondary`, `space.2`, `space.4`.
- Acessibilidade: `sheet` é dialog (foco preso, Esc fecha, foco volta ao marcador ou item de origem); `panel` é `<aside aria-label={roomCard.title}>` com foco no `<h2>`; Esc fecha o card e devolve o foco a quem o abriu (marcador, item da lista ou botão); fatos em `<dl>`; preço lido como "por noite" e "no total".
- Conteúdo: `roomCard.*`, `room.*`, `viewType.*`, `boardType.*`.
- Interação com o 3D: abrir → `selected` + `focus({ kind: 'room', id }, { animate })`; fechar → remove a seleção, sem mover a câmera.

## RoomTour
- Objetivo: ver o interior e sair sem se perder.
- Anatomia: tela cheia; barra superior com `tour.title` e botão **"Fechar"** com texto (sempre visível, não some com o tempo); imagem; anterior/próxima; contador `tour.position`; legenda = `alt`. Com `tourUrl`, botão `tour.open360` abre o passeio em nova aba (rótulo avisa); nada é embutido nem baixado antes do clique.
- Variantes: única. Sem `photos` e sem `tourUrl` o botão "Ver o tour" não aparece (no card fica o placeholder).
- Estados: loading (Skeleton da imagem), erro de imagem (`tour.imageError`, navegação segue), primeira/última (botão `aria-disabled`, sem volta circular).
- Tokens: `color.surface.scene`, `color.text.on-dark`, `shadow.focus-on-dark`, `size.touch-min`, `motion.base` (com `reduced`: sem deslizar).
- Acessibilidade: dialog; foco inicial em "Fechar"; ← → trocam imagem; Esc e "voltar" do aparelho fecham o tour (não o card); gesto de arrastar tem botões equivalentes; sem autoplay.
- Conteúdo: `tour.*`.
- Interação com o 3D: nenhuma (a cena pausa atrás).

## CompareTray
- Objetivo: juntar até 3 quartos antes de comparar.
- Anatomia: um item por quarto (selo 1–3, número, "×"), contador `compare.count`, botão `compare.open`.
- Variantes: sm/md faixa acima da SelectionActionBar; lg+ no rodapé da área central. Oculta sem itens.
- Estados: 1 item (`compare.open` `aria-disabled` com `compare.needTwo`); 3 itens (os "Comparar" restantes ficam `aria-disabled` com `compare.full`). No card e na lista o botão alterna `compare.add` / `compare.remove` (`aria-pressed`).
- Tokens: `color.surface.raised`, `color.border.subtle`, `color.3d.compared`, `radius.md`, `size.touch-min`, `space.2`.
- Acessibilidade: `<div role="region" aria-label={compare.title}>`; mudanças anunciadas em `role="status"`; remover leva o foco ao próximo item.
- Interação com o 3D: `setRoomStates` com `compared` e a posição (pista: selo numerado).

## CompareView
- Objetivo: mostrar o que muda e quanto custa a mais.
- Anatomia: `<table>`; colunas = quartos (foto, número, categoria, "×"); linhas: preço por noite, total, regime, capacidade, m², vista, andar, minutos a pé por POI, acessível, pet; rodapé com "Reservar" por coluna.
- **Diferença destacada:** base = menor preço por noite entre os comparados (empate: o primeiro). As demais colunas mostram, logo abaixo do preço, chip `compare.moreNightly` e `compare.moreTotal`; a base mostra `compare.cheapest`; empate mostra `compare.samePrice`. Linhas em que há diferença recebem `compare.differs` (texto + peso 700 + fundo, não só cor). Não afirmar que um atributo causa a diferença de preço. A comparação usa o mesmo regime em todas as colunas (seletor no topo); quarto sem esse regime mostra `compare.boardUnavailable` e fica fora do cálculo. Alternador `compare.onlyDifferences`.
- Variantes: sm/md tela cheia, primeira coluna (rótulos) fixa e rolagem horizontal com 2 quartos visíveis; lg+ dialog de até 960 px.
- Estados: loading por coluna; erro por coluna (`roomCard.error`); esgotado (`room.soldOut`, sem "Reservar"); sem datas (sem linhas de preço, com `state.noDates.*`); menos de 2 itens → fecha.
- Tokens: os do RoomCard + `color.3d.compared`.
- Acessibilidade: dialog; `<caption>` = `compare.title`; `<th scope="col|row">`; contêiner rolável focável e rotulado; chip lido junto da célula de preço.
- Conteúdo: `compare.*`.
- Interação com o 3D: nenhuma além do estado `compared`.

## Lista equivalente
Complementa o CategoryListItem: cada categoria ganha botão `list.showRooms` (`aria-expanded`) com `<ul>` dos quartos: número, andar, vista, minutos ao POI mais próximo, preço por noite e total, estado em texto (`legend.*`), "Detalhes" (abre RoomCard) e "Comparar". Tudo que se faz no 3D ou na planta (ver, comparar, tour, reservar) se faz aqui. Com `room` na URL e `view=list`, a categoria abre expandida.

## BookingSummary
- Objetivo: conferir o que vai para o checkout do resort e sair com confiança. Ativo na S4 (`POST /v1/resorts/{slug}/handoff`).
- Anatomia: datas e noites, hóspedes (com idades), categoria, número do quarto, regime, total, aviso `summary.paymentNotice` (sempre visível, acima do `cta`), `cta` `summary.continue`, "Voltar". Com `exactRoomSelectable`, linha do quarto exato e taxa (`summary.exactRoomFee`, se `fee`); sem isso, `summary.roomNotGuaranteed`. **O que vai ao checkout** = categoria, regime, `roomId` (só com quarto exato), datas e ocupação da busca; nenhum dado pessoal sai daqui e o resumo não pede nenhum.
- Variantes: folha (sm/md) ou dialog 480 px (lg+).
- Estados (a área do `cta` e uma região `role="status"` mudam; os dados da seleção ficam sempre visíveis):
  | Estado | Quando | Tela |
  |---|---|---|
  | default | seleção válida | `cta` `summary.continue` |
  | gerando | POST em andamento | `cta` em loading com `summary.continueBusy`, `aria-disabled`; "Voltar" segue ativo e cancela (ignora a resposta) |
  | lento | > 4 s sem resposta | acrescenta `summary.slow` no `role="status"`; sem timeout visual até o do cliente |
  | redirecionando | 201 recebido | `summary.redirecting` + `summary.redirectingHelp`; abre `checkoutUrl` (mesma aba no celular, nova aba no desktop: decisão do Frontend; se bloqueada, fica o botão `summary.openManually`, que é um `<a href>`). O estado volta a "default" se a página reaparecer (voltar do navegador) |
  | expirado | `now > expiresAt` ao clicar de novo em "Abrir" ou ao voltar com a folha aberta | StatusBanner `warn` `summary.expired.*`; ação `summary.expired.retry` gera outro link; `expiresAt` não é mostrado como contagem regressiva |
  | indisponível | 409 | StateView `summary.unavailable.*`; ação `summary.unavailable.action` fecha o resumo e abre a lista; "Próximo quarto disponível" continua no 3D |
  | validação | 400 | `summary.invalid.text` e "Voltar" (levando à busca) |
  | erro do motor | 503 `booking-engine-unavailable` ou `service-unavailable` | StateView `summary.engineDown.*` com "Tentar de novo"; `summary.engineDown.whatsapp` só se o tenant tiver número; `code` do Problem em `small` |
  | `stale` / esgotado | preço antigo / sem oferta | `state.stale.text`; `roomCard.soldOut` e `cta` oculto |
- Tokens: os do RoomCard + `color.feedback.warn-*` (via StatusBanner/StateView).
- Acessibilidade: dialog, dados em `<dl>`, foco no título ao abrir; ao mudar de estado o foco vai ao título do novo bloco (erros) ou fica no `cta` (gerando); anúncios em `role="status"` (`aria-live="polite"`), erros em `role="alert"`; `rel="noopener noreferrer"` em links externos.
- Conteúdo: `summary.*`. `summary.soon` está obsoleta.
- Interação com o 3D: nenhuma (a cena fica como estava; a seleção persiste).
- Evento C9: `handoff_started` ao clicar em `cta` (o Frontend envia; sem dados pessoais).

## ShareSheet
- Objetivo: compartilhar a busca ou o quarto aberto sem sair do app.
- Anatomia: título `share.title`, escopo (`share.scopeSearch` ou `share.scopeRoom` com `room` na URL; um só, nunca escolha), campo somente leitura `share.linkLabel` com a URL, botões `share.whatsapp` e `share.copy`, aviso `share.priceNotice`. Em aparelhos com `navigator.share`, "Compartilhar" no cabeçalho pode chamar a folha nativa direto e esta folha fica para o fallback.
- Variantes: folha (sm/md), popover ancorado ao botão do cabeçalho (lg+).
- Estados: default; preparando (`share.creating`, só se o link depender de chamada); copiado (botão vira `share.copied` por 3 s e anuncia em `role="status"`); erro (`share.error` com "Tentar de novo"); falha ao copiar (`share.copyFailed` e o campo vem selecionado). `share.whatsapp` abre `https://wa.me/?text=` com `share.message` (ou `share.messageSearch`) em nova aba; o texto leva só nome do resort e URL; é um link (`<a>`), sem número de destinatário (o hóspede escolhe quem). Não depende do número de WhatsApp do resort.
- A URL é a do `GET /share` do resort (HTML com Open Graph que redireciona ao app), com `room` e a busca; sem PII. Evento C9: `share_link_created` ao copiar ou abrir o WhatsApp.
- Tokens: `color.surface.raised`, `color.border.subtle`, `shadow.sheet`, `radius.lg`, `size.touch-min`, `color.feedback.success` para o "copiado" (com ícone e texto).
- Acessibilidade: dialog (sm/md) ou popover com foco preso e Esc; o campo tem rótulo e é selecionável; foco volta ao botão do cabeçalho.
- Conteúdo: `share.*`, `header.share`, `header.linkCopied`.
- Interação com o 3D: nenhuma.

## ReturnBanner
- Objetivo: ao voltar do checkout (botão voltar do navegador ou nova visita pelo mesmo link), mostrar que nada se perdeu.
- Anatomia: StatusBanner `info` com `return.title` e `return.text`, ação `return.refresh` (refaz a busca; os preços mostram `state.offline.priceMayChange` até chegar) e dispensar `return.dismiss`.
- Regra: a restauração vem só da URL (`room`, `compare`, busca, filtros); o banner aparece quando a página é restaurada depois de um handoff nesta sessão (marca em `sessionStorage`, sem dado pessoal). Com `expiresAt` vencido o BookingSummary reabre no estado expirado se estava aberto. O foco vai ao `<h2>` do card ou ao topo da página, não ao banner.
- Estados: visível, dispensado (some até o próximo handoff). Tokens: os do StatusBanner (`info`). Acessibilidade: `role="status"`, não rouba o foco, dispensável por teclado.
- Conteúdo: `return.*`. Interação com o 3D: nenhuma; o card reabre com `selected` e `focus` já da S3.

## Prévia Open Graph
- Objetivo: o link colado no WhatsApp mostra o resort, o quarto e o preço de referência sem expor dado pessoal.
- Tags (HTML do `/share`): `og:title` = `share.og.title` (quarto) ou `share.og.titleSearch`; `og:description` = `share.og.description` ou `share.og.descriptionSearch`; `og:image` = imagem do tenant em 1200 × 630 (foto do quarto/categoria ou logo sobre `brand.primary`; no resort fictício `[A_PREENCHER]`, nunca imagem inventada); `og:type` = `website`; `og:locale` do idioma do link; `og:url`; `twitter:card` = `summary_large_image`. Idioma: o do parâmetro `lang` do link, senão o do tenant.
- Layout de referência (cartão 1200 × 630): imagem ocupa o cartão, faixa inferior `brand.primary` com nome do resort e `og:title`; texto do preço só se vier do C3. Preço = menor oferta pública do quarto/categoria, "a partir de", sem datas. Sem preço, usa a variante `*Search`.
- Limites: título ≤ 60, descrição ≤ 110 caracteres (cortar na palavra, sem reticências no meio de número). Sem nome de hóspede, datas, idades de crianças, e-mail ou telefone no HTML.
- Acessibilidade: `og:image:alt` com o título.

## Correções de backlog (S3-QA-D19, D20)
- **PlaceChips (D19):** o chip focado ou selecionado rola para ficar inteiramente visível (`scrollIntoView({ inline: 'center' })`, ou `scroll-margin-inline: 24px` na fileira); nenhum chip fica com menos de 100% à mostra após o foco; com `prefers-reduced-motion` a rolagem é instantânea.
- **CompareTray (D20):** a bandeja não pode cobrir controles do 3D. Abaixo de 1440 px a bandeja é uma linha única (selos 1–3 compactos, `compare.count` e `compare.open`, sem quebra); os controles do 3D ("Próximo quarto disponível", legenda) sobem acima dela (`bottom` = altura da bandeja + `space.2`) e a altura útil da cena desconta a bandeja. A 1024 × 768 o botão não pode ficar coberto nem com card aberto (com card, a legenda recolhe).


---

# S5 · Painel do gestor

Telas e fluxos: [`telas-s5.md`](telas-s5.md). Chaves: `admin.*` em [`i18n-s1.md`](i18n-s1.md). O painel reutiliza `Button`, `StatusBanner`, `StateView`, `Skeleton e LoadProgress` e os estados comuns do início deste arquivo. **Regra de foco para todos os componentes abaixo** (R-FOCO): o elemento focado nunca fica atrás de barra fixa, diálogo ou toast; contêiner de rolagem com `scroll-padding-block` = altura das barras fixas + `space.2`; anel `shadow.focus` (`shadow.focus-on-dark` sobre o menu e a cena); alvo ≥ `size.touch-min`; sem atalhos de tecla única.

## AdminShell
- Objetivo: casca do painel (menu, conteúdo, barra de ação).
- Anatomia: link `admin.shell.skip`, cabeçalho com nome do resort e menu da conta, `<nav aria-label="admin.shell.nav">`, `<main id>` com `<h1>`, região `role="status"` global (visualmente oculta) para anúncios.
- Variantes: `lg+` menu lateral fixo 256 px (fundo `color.brand.primary`, texto `color.text.on-dark`, foco `shadow.focus-on-dark`); `md` e `sm` menu em gaveta aberta por botão `admin.shell.menu` (`aria-expanded`, foco preso, Esc fecha e devolve o foco ao botão).
- Estados: item atual `aria-current="page"` (+ barra de 4 px e peso, não só cor), item `admin.nav.soon` desabilitado com motivo, carregando, sessão expirada.
- Tokens: `color.brand.primary`, `color.surface.base`, `color.surface.raised`, `color.border.subtle`, `typography.*`, `space.*`, `shadow.focus`, `shadow.focus-on-dark`.
- Acessibilidade: landmarks `banner`, `navigation`, `main`; foco no `<h1>` ao trocar de rota; ordem de Tab = ordem visual.
- Interação com o 3D: nenhuma.

## LoginForm
- Anatomia: `<form>`, `FormField` e-mail, `FormField` senha com botão mostrar/ocultar (`aria-pressed`, nome `admin.login.showPassword`), `Button primary` `admin.login.submit`, link `admin.login.forgot`.
- Estados: padrão, enviando, credencial inválida (mensagem única, sem revelar se o e-mail existe), bloqueado, sem rede, sessão expirada. Erros em resumo `role="alert"`.
- Acessibilidade: `autocomplete`, rótulos visíveis, Enter envia, foco no `<h1>` ao abrir.

## FormField
- Anatomia: rótulo visível acima, campo, ajuda (`aria-describedby`), erro com ícone e texto (`aria-invalid`), contador opcional. Altura `size.control`. Obrigatório marcado com texto `admin.form.required`, não só asterisco.
- Estados: default, hover, focus (anel), preenchido, erro, desabilitado (motivo), somente leitura (fundo `color.surface.base`, sem aparência de desabilitado).
- Tokens: `color.border.control`, `color.feedback.error`, `radius.md`, `typography.body`.

## ResortForm
- Campos: nome, cidade, estado, país, fuso, idioma padrão, idiomas ativos (grupo `fieldset`/`legend`), `slug` somente leitura. Barra `Salvar`/`Descartar` na rolagem do formulário (não fixa abaixo de `lg`). Alterações não salvas: diálogo ao sair.

## ThemeEditor
- Campos: logo (`UploadCard` compacto + `alt`), cor principal, cor de destaque (`ColorField`: hex + amostra + seletor nativo), fonte dos títulos, fonte do texto (campo de texto com lista de sugestões; só nome da família), cantos (`radiogroup` de 3 valores: 0,5 / 1 / 1,5). Nada além do C1.
- Estados: padrão, sujo, validando, hex inválido, com aviso de contraste, publicando, publicado, erro de logo.
- Acessibilidade: cada `ColorField` tem rótulo e anuncia o resultado do contraste por `role="status"`; a amostra tem `aria-hidden` e o hex em texto é a informação.

## ContrastAlert
- Objetivo: mostrar os 3 pares da regra do C1 e o fallback.
- Anatomia: linhas "par · razão (2 casas, truncada) · ✓/!"; quando há aviso: cor original, cor efetiva, explicação (`admin.theme.contrast.*`), ação "Usar a cor efetiva".
- Variantes: ok (`color.feedback.success` + ícone), aviso (`color.feedback.warning` + ícone). **Não bloqueia.**
- Acessibilidade: `role="status"`; razão e estado em texto; cores em texto hex; não depende de cor. A cor efetiva vem do Backend (`UpdateTheme`); o cálculo local de `contrast.py` só adianta o feedback.

## ThemePreview
- Anatomia: contêiner com as variáveis do tema só dentro dele, alternância Celular/Desktop (`radiogroup`), selo `admin.theme.preview.draft`, amostra com cabeçalho, chip, card de quarto e botão `cta` (componentes reais de `packages/ui`, dados de exemplo fixos sem preço real: usar `[A_PREENCHER]`).
- Acessibilidade: `role="img"` com `aria-label` descritivo **ou** região `inert`; nunca introduz tabulação própria. As cores dos estados do 3D permanecem as do sistema (aviso `admin.theme.systemColors`).

## UploadCard
- Estados: aguardando, validando local (extensão, tamanho ≤ 50 MB para o modelo), enviando (progresso), processando (indeterminado), validado, com problemas, erro de rede (retomar), cancelado.
- Anatomia: área de soltar **e** botão `Escolher arquivo` (equivalente obrigatório), nome e tamanho, `progressbar` (`aria-valuenow`, `aria-valuetext` "{pct} %"), botão cancelar, resultado.
- Acessibilidade: a área de soltar não é a única via; anúncios de progresso em marcos de 25 % e ao concluir; erro em `role="alert"`; o foco permanece no botão que iniciou o envio e, ao concluir, **não** é movido.
- Tokens: `color.action.primary` (barra), `color.border.subtle`, `color.feedback.*`, `motion.*` (sem animação com reduced).

## ValidationChecklist
- Anatomia: lista `<ul>` de checagens; cada item ícone (`✓` / `!` / `✕`) + rótulo + resumo `{found} de {total}` + detalhe expansível (`aria-expanded`, botão com nome da checagem).
- Severidades: conforme, aviso (não bloqueia), bloqueia. Ícone e texto sempre juntos.

## PendingList
- Anatomia: abas "Pendências {n}" / "Todos {n}" (`tablist`), campo de busca, lista de linhas (quarto + problema por texto). Padrão ARIA de listbox/tabs; Home/End; a linha atual tem `aria-current` e borda 2 px.
- Estados: carregando (Skeleton), vazia (StateView positivo), sem resultado da busca, com pendências.
- R-FOCO: a lista rola em contêiner próprio com `scroll-padding`; a linha focada fica sempre visível.

## MappingPanel
- Anatomia: quarto, `combobox` "Nó 3D" (nós livres do manifesto), `combobox` "Forma 2D", mini-mapa da planta (formas focáveis, `role="button"`, `aria-pressed`), categoria (`select`), minutos a pé calculados (somente leitura), avisos do quarto, ações `Salvar e próxima pendência`, `Pular`, `Desvincular`.
- Interação com o 3D: o clique no 3D (`lg+`) preenche o campo "Nó 3D"; o campo escolhido focaliza o nó na cena sem mover o foco do teclado. A cena é `aria-hidden`; o combobox é a interface acessível primária. Sem WebGL: só combobox e mini-mapa.
- Estados: sem quarto selecionado, quarto selecionado, salvando, salvo, conflito de nó duplicado, sem permissão.

## PublishBar
- Anatomia: progresso `{done} de {total}`, contagem de bloqueios, botão `Publicar` (desabilitado com `aria-describedby` do motivo). Fixa no rodapé em `lg+`; no fluxo abaixo disso.
- R-FOCO: o conteúdo reserva a altura da barra (`scroll-padding-bottom`); nenhum foco fica sob ela. Diálogo de confirmação com foco inicial em "Cancelar".

## ExactRoomRule
- Anatomia: `switch`, campo de taxa (inteiro em reais, sem valor padrão), categorias (checkboxes), prévia do texto do hóspede (`summary.exactRoomFee`), `Salvar regras`. Somente `owner` e `manager`.
- Estados: desligado (campos desabilitados com motivo), ligado e válido, taxa inválida, salvando, salvo, motor desconectado (aviso).
