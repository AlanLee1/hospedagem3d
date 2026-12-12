# Telas do painel do gestor (S5)

> C2 v1.4.0 · Agente de Design · 2026-12-12. Origem: `../../../design/canvas/project/Gestor-*.dc.html` (referência; os números do canvas são ilustrativos e **não** entram em spec, teste ou seed). Componentes: [`components.md`](components.md) (seção S5). Textos: chaves `admin.*` em [`i18n-s1.md`](i18n-s1.md). Contrato de dados: `contracts/api/admin.openapi.yaml` (C4). Tokens: C1 sem novos tokens (o painel usa os do SaaS, nunca o tema do tenant, exceto na pré-visualização).
> Breakpoints do painel: `lg` ≥ 1024 é o alvo; 768–1023 funciona com menu recolhido; `sm` < 768 mostra todas as telas em coluna única, mas o **mapeamento clicando no 3D** é só `lg+` (abaixo disso, vale o seletor por lista, ver T-A5).

## Papéis (C4 `x-roles`)
`owner`, `manager`, `operator`. Ação que o papel não pode fazer fica **visível e desabilitada** (`aria-disabled`), com o motivo em `admin.role.denied` ligado por `aria-describedby`; nunca some. `operator` só mapeia e valida. Só `owner` altera o motor de reservas.

## Regras transversais de acesso por teclado e foco (normativas)
1. **Foco nunca coberto (WCAG 2.4.11 AA).** Barra superior, barra de publicar, cabeçalho de tabela e toasts não podem esconder o elemento focado. Implementação: `scroll-padding-block` no contêiner de rolagem = altura das barras fixas + `space.2`; ao focar, o elemento é levado para dentro da área livre (`scrollIntoView({block:'nearest'})` com a margem). Barra de publicar fixa no rodapé só em `lg+`; abaixo disso, fica no fluxo (não fixa).
2. **Anel de foco** `shadow.focus` (`shadow.focus-on-dark` sobre o menu lateral escuro e sobre a cena), visível em todo controle, 3 px, contraste ≥ 3:1 com o fundo. Nunca `outline: none` sem substituto. Em `forced-colors`, usar `outline: 2px solid Highlight`.
3. **Ordem de Tab = ordem visual**: link "Pular para o conteúdo" (`admin.shell.skip`, primeiro foco da página) → menu → conteúdo → barra de ação. Sem `tabindex` positivo. Menu: `<nav aria-label>`, item atual com `aria-current="page"`. Um `<h1>` por tela; ao navegar entre telas o foco vai ao `<h1>` (`tabindex="-1"`) e o título do documento muda.
4. **Diálogos** (confirmar publicação, trocar arquivo, sessão expirada): `role="dialog"`/`alertdialog`, `aria-modal`, foco preso, Esc fecha (exceto `alertdialog` de erro bloqueante), foco inicial no primeiro controle seguro (nunca no destrutivo), foco devolvido a quem abriu. O fundo fica `inert`. O diálogo nunca cobre o próprio foco: altura máxima `100dvh − space.6` com rolagem interna.
5. **Anúncios** sem roubar o foco: `role="status"` (salvo, progresso em marcos de 25 %, contagem de pendências) e `role="alert"` só para falha. Toast em canto inferior direito, **fora** da área de ação, dispensável por teclado (Esc) e sem prazo menor que 8 s; com leitor de tela o anúncio é a fonte, o toast é redundante.
6. **Erros de formulário**: ao enviar com erro, resumo no topo (`role="alert"`, `<h2>` + lista de links para os campos) e foco no resumo; cada campo tem `aria-invalid`, `aria-describedby` do erro e texto ao lado, nunca só cor.
7. **Alvo** ≥ 44 px (`size.touch-min`); espaçamento mínimo de 8 px entre alvos adjacentes.
8. **Atalhos de teclado** de caractere único: nenhum. Setas só dentro de widgets compostos (lista, abas), conforme o padrão ARIA, com Tab saindo do widget.
9. **Movimento**: `motion.reduced` com `prefers-reduced-motion`; barra de progresso sem animação de listras; câmera da cena de mapeamento salta em vez de voar.
10. **Cor nunca é a única informação**: status usa ícone + texto (`✓ Conforme`, `! Pendente`), como no restante do C2.

## Inventário de telas

| ID | Tela | Rota | Papéis que editam |
|---|---|---|---|
| T-A1 | Login | `/admin/login` | todos |
| T-A2 | Dados do resort | `/admin/resort` | owner, manager |
| T-A3 | Tema | `/admin/tema` | owner, manager |
| T-A4 | Modelo 3D e plantas (upload) | `/admin/modelo` | owner, manager |
| T-A5 | Mapeamento de quartos | `/admin/mapeamento` | owner, manager, operator |
| T-A6 | Publicar | `/admin/publicar` (também barra fixa em T-A5) | owner, manager |
| T-A7 | Motor de reservas e quarto exato | `/admin/motor` | owner (motor), owner/manager (regra) |

Estados de todas: *carregando* (Skeleton, `aria-busy`), *erro de carga* (StateView `admin.state.loadError` + tentar de novo), *sem permissão* (`admin.role.denied`), *sessão expirada* (alertdialog `admin.session.*`, refaz login sem perder o formulário), *offline* (StatusBanner `admin.state.offline`, ações de gravar desabilitadas com motivo).

## T-A1 · Login (1440: duas colunas · 390: uma)
- Coluna esquerda (só `lg+`): marca do SaaS, `admin.login.headline`, `admin.login.sub`. Coluna do formulário: `<h1>` `admin.login.title`, campos e-mail e senha (rótulo visível, `autocomplete="username"` e `current-password`, mostrar/ocultar senha como botão com `aria-pressed`), `Entrar`, link `admin.login.forgot`.
- Estados: padrão; enviando (botão `loading`, campos `readonly`); credencial inválida (mensagem única `admin.login.invalid`, **sem dizer** se o e-mail existe); conta bloqueada/limite de tentativas (`admin.login.locked`); sem rede (`admin.state.offline`); sessão expirada ao voltar (`admin.login.expired`).
- Foco: ao carregar, no `<h1>`; em erro, no resumo de erro; nunca em autofocus que cubra o título. Enter envia. Sem CAPTCHA no design (decisão de segurança é do Backend/Ops).
- Sem dados: o placeholder do e-mail é texto neutro (`admin.login.emailPlaceholder` = `nome@exemplo.com`), nunca e-mail real.

## T-A2 · Dados do resort
Formulário de uma coluna (máx. 640 px) com os campos do `ResortSettings` (C4): nome, cidade, estado, país (código de 2 letras, lista), fuso horário, idioma padrão e idiomas ativos (grupo de checkboxes; o padrão precisa estar entre os ativos, senão erro `admin.resort.defaultNotActive`). `slug` somente leitura. Barra de ação: `Salvar` (primário) e `Descartar`; alterações não salvas avisam ao sair (`admin.unsaved.*`, diálogo). Estados: padrão, sujo, salvando, salvo (`role="status"`), erro de validação por campo, conflito de versão (`admin.conflict`).

## T-A3 · Tema com pré-visualização ao vivo (1440: editor 480 px + pré-visualização · 390: abas Editar/Pré-visualizar)
- **Campos (exatamente o C1)**: logo (envio + `alt` obrigatório), cor principal, cor de destaque, fonte dos títulos, fonte do texto, cantos (3 opções: `radius.scale` 0,5 / 1 / 1,5; grupo de rádio com rótulos "Retos / Suaves / Redondos"). Nada além disso é editável; o aviso `admin.theme.systemColors` explica que estados do 3D e feedback são do sistema.
- **Cor**: campo de texto hexadecimal (`#RRGGBB`, validado) + amostra; seletor nativo `<input type="color">` como complemento, nunca o único meio.
- **Alerta de contraste** (`ContrastAlert`): para cada par da regra normativa do C1 (`primary` × branco, `primary` × `surface.base`, `cta` derivado × branco) mostra a razão **truncada em 2 casas**, ✓ ou !, a **cor original** e a **cor efetiva** lado a lado (a efetiva vem do Backend, que devolve o fallback em `UpdateTheme`; o painel só exibe, não recalcula como fonte de verdade; pode recalcular localmente para feedback imediato e sobrescrever com a resposta). Avisos `THEME_PRIMARY_CONTRAST` e `THEME_ACCENT_CONTRAST` mapeiam a `admin.theme.contrast.primary` e `.accent`. **Não bloqueia salvar** (regra do C1); informa. Ação opcional "Usar a cor efetiva" copia o valor.
- **Pré-visualização**: iframe-free, o componente `ThemePreview` aplica as variáveis do tema só dentro do seu contêiner (`data-theme-preview`), em dois tamanhos (Celular / Desktop, rádio) e com os componentes reais do guest (cabeçalho, chip, card, botão `cta`). Selo `admin.theme.preview.draft` ("não publicada"). A pré-visualização é decorativa-informativa: `aria-label` descreve; o conteúdo interno fica `inert` (não é tabulável), para não prender o teclado.
- Barra de ação: `Descartar` e `Publicar tema` (cria nova `version`; diálogo de confirmação `admin.theme.publish.*`, mostra a versão nova). `Publicar` desabilitado sem alterações.
- Estados: padrão, sujo, validando (debounce 300 ms, `aria-busy` na região do alerta), hex inválido (erro por campo), contraste com aviso, salvando, publicado, erro de envio do logo (formato, > limite, `admin.upload.error.*`), falha da API.
- Foco: ao mudar uma cor o foco permanece no campo; o resultado do contraste é anunciado por `role="status"` (uma frase, `admin.theme.contrast.announce`), não por mudança de foco.

## T-A4 · Modelo 3D e plantas (upload com progresso e validação)
- **Cartão do modelo**: arquivo atual (nome, tamanho, data, versão), botão `Enviar modelo`/`Nova versão`. Aceita `.glb`/`.gltf` até **50 MB** (limite do C4); soltar arquivo ou escolher por botão (a área de soltar tem equivalente por botão, obrigatório).
- **Fluxo do upload** (`UploadCard`, estados): 1 *aguardando*; 2 *validando o arquivo local* (nome, extensão, tamanho antes de enviar; erro imediato `admin.upload.error.type|size`); 3 *enviando* (barra `role="progressbar"` com `aria-valuenow` em %, texto "{pct} %, {sent} de {total}", cancelar); 4 *processando* (indeterminado, `admin.upload.processing`); 5 *validado* ou 6 *com problemas*; 7 *erro de rede* (retomar/`Tentar de novo`, sem perder o arquivo escolhido); 8 *cancelado*. Progresso é anunciado em marcos de 25 % e ao concluir, nunca a cada percentual.
- **Lista de verificação do modelo** (`ValidationChecklist`, uma linha por checagem, ícone + texto + detalhe expansível): escala em metros e eixo Y; pontos de interesse encontrados `{found} de {total}`; quartos com nó `ROOM_` `{found} de {total}`, listando os que faltam; versão leve para celular gerada. Os números vêm do relatório do Backend; no canvas eram ilustrativos. Cada linha: `✓ Conforme`, `! Aviso` (não bloqueia), `✕ Bloqueia a publicação`.
- **Plantas 2D** por andar: lista de (bloco · andar) com estado `Enviada`/`Falta enviar`, botão `Enviar SVG` ou `Trocar` (um por linha, nome acessível inclui o bloco e o andar), contagem `{done} de {total}`. SVG precisa de um `id` por quarto (`room-A-214`); formatos fora do esperado → erro `admin.upload.error.svg`.
- CTA da tela: `Ir para o mapeamento` (link), habilitado depois do modelo validado.
- Foco: ao concluir a validação, o foco **não** se move; o resumo vai ao `role="status"`. Se houver bloqueios, o link "Ver problemas" leva ao primeiro item bloqueante (foco no item).

## T-A5 · Mapeamento de quartos (1440: 3 colunas: pendências 320 · cena 3D · painel do vínculo 360 · 390: lista e painel em folhas)
Objetivo: cada quarto precisa de **um nó 3D** e **uma forma 2D**, exclusivos, e categoria (C4 `MapRoomToSceneNode`; validação `ManifestValidationReport`).
- **Cabeçalho**: `<h1>`, progresso `{done} de {total} vinculados` (barra `progressbar` + texto, nunca só a barra) e a ação **Publicar** (desabilitada enquanto houver bloqueios, com o motivo `admin.map.publishBlocked` e a contagem).
- **Lista de pendências** (`PendingList`, coluna esquerda): abas "Pendências {n}" e "Todos {n}" (`role="tablist"`, setas). Cada linha é um botão: número do quarto + código do problema em texto (`ROOM_WITHOUT_NODE` → `admin.map.issue.roomWithoutNode` "Sem nó 3D", `ROOM_WITHOUT_SHAPE` → "Sem forma 2D", `DUPLICATE_NODE` → "Nó ligado a 2 quartos", sem categoria, `UNKNOWN_POI`, `ORPHAN_NODE`, `ORPHAN_SHAPE`); busca por número (`admin.map.search`); a seleção usa `aria-current="true"` + realce com borda 2 px, nunca só cor. A lista é `listbox` de seleção única com Tab até ela e setas dentro (`aria-activedescendant` ou foco móvel, a escolha é do Front desde que o foco fique visível); Home/End vão ao primeiro/último; digitar não filtra.
- **Vincular pelo 3D**: com um quarto selecionado, a cena entra em modo "escolher nó" (`admin.map.pick3d`): o nó sob o cursor realça (cor de `hover` do 3D, mais contorno), o clique vincula e confirma no painel. **Equivalente por teclado e leitor de tela (obrigatório)**: campo **"Nó 3D"** no painel do vínculo, um *combobox* com a lista de nós `ROOM_*` do manifesto ainda livres (e o atual), filtrável por digitação, setas e Enter; ao escolher, a cena foca o nó (sem tirar o foco do campo). A cena em si é um `role="application"` **não** necessário: o canvas é `aria-hidden` e o seletor por lista é a interface acessível primária. O mesmo vale para a **forma 2D**: clicar na forma no mini-mapa da planta (bloco/andar do quarto) ou escolher no combobox "Forma 2D". As formas SVG do mini-mapa são focáveis (`tabindex="0"`, `role="button"`, nome "Forma {id}", `aria-pressed` se vinculada ao quarto atual).
- **Painel do vínculo**: quarto, nó 3D, forma 2D, categoria (seleção), minutos a pé até os POIs **calculados pelo modelo** (somente leitura; sem valor digitado), avisos do quarto (ex.: "B-108 usa o mesmo nó de B-109. Resolva antes de publicar", `admin.map.duplicate`, `role="alert"` quando surge). Ações: `Salvar e próxima pendência` (move o foco ao `<h2>` do próximo quarto e anuncia "Quarto {n} vinculado. {rest} pendências."), `Pular` (vai ao próximo sem salvar), `Desvincular`.
- Estados: lista vazia (nenhuma pendência: StateView positivo `admin.map.allDone` + botão Publicar em foco lógico); carregando manifesto; erro ao carregar o modelo (cai no modo lista, com aviso `admin.map.sceneFallback`: sem WebGL o seletor por lista basta); salvando vínculo; conflito (nó já usado por outro quarto: erro inline + ação "Ver o outro quarto"); sem permissão.
- Em `sm`/`md` o 3D não é oferecido; só o combobox e o mini-mapa 2D (aviso `admin.map.desktopHint`).
- Foco: ao selecionar um quarto na lista, o foco **fica na linha** e o painel atualiza (anúncio `role="status"`); a barra de publicar fixa respeita a regra 1.

## T-A6 · Publicar
- Relatório de validação (C5 / `ManifestValidationReport`): contagem por severidade (`blocking`, `warning`) e lista agrupada por código, cada item com link "Corrigir" que leva a T-A5 com o quarto selecionado.
- `Publicar` só habilita com zero bloqueios. Diálogo de confirmação (`admin.publish.confirm.*`) diz o que muda para o hóspede; o botão de confirmar não é o foco inicial (o foco inicial é "Cancelar").
- Estados: validando (`aria-busy`), com bloqueios, só avisos (publicável), válido, publicando (botão `loading`), **publicado** (`role="status"` + versão e data/hora, link para abrir o resort em nova aba com `rel="noopener"` e aviso "abre em nova aba"), erro da API (mantém o relatório), conflito (outra pessoa publicou antes: `admin.publish.conflict`).

## T-A7 · Motor de reservas e quarto exato (status e regra)
- **Status do motor**: `Conectado`/`Sem resposta`/`Não configurado` com ícone + texto; sem tempos ou contagens inventados (só os que a API devolve). Ações `Testar conexão` (resultado em `role="status"`), editável só por `owner`.
- **Quarto exato**: interruptor `role="switch"` (rótulo `admin.exact.enable`), taxa em reais (campo numérico, inteiro, `inputmode="numeric"`, **sem valor padrão**), cobrança "por estadia", lista de categorias a que se aplica (checkboxes, vindas do catálogo), e a **prévia do que o hóspede vê** construída com a chave guest `summary.exactRoomFee`. Sem taxa válida, `Salvar` fica desabilitado com o motivo.
- Estados: carregando, salvo, erro de validação (taxa vazia/negativa), sem permissão, motor desconectado (a regra pode ser salva, mas há aviso).

## Pontos em aberto (para o Orquestrador)
- **Fora da S5, mantidas só como referência**: Métricas (funil C9, "dados ilustrativos") e Equipe (convites) ficam para S6/S7; os rótulos do menu existem desabilitados com `admin.nav.soon`.
- **Dados do resort** (C7 do `mudancas-v0.md`) separados do modelo 3D: resolvido aqui como T-A2.
- O C4 não tem operação de **convite/papel** nem de **troca de senha**: o painel não as desenha; `admin.login.forgot` aponta para um fluxo a definir (não implementar sem contrato).
- Texto das mensagens de `ROOM_WITHOUT_NODE` etc. é do Frontend a partir do `code`; o `message` do Backend nunca é exibido cru (pode estar em pt-BR apenas).
