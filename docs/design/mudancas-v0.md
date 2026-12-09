# Registro de mudanças em relação ao mockup v0

> Mockup v0: https://claude.ai/artifact/8rGatrtV9evSTs13YLBHkL (página "Mockup original (v0)" do canvas). Ponto de partida, não verdade.
> Parte A = mudanças já desenhadas no canvas de S1 (`../../../design/`). Parte B = ajustes feitos ao fechar a F1 (contrato C1 v0.2.0). Parte C = divergências que ficam abertas. Parte D = ajustes do congelamento v1.0.0 (F2).

## A. Mudanças de produto e interface (canvas S1)

| # | v0 | Agora | Por quê |
|---|---|---|---|
| A1 | Só desktop, 3D como tela principal | Celular primeiro; planta 2D é o padrão no celular e o 3D é sob demanda | Contexto §3.4 (mobile primeiro, 2D antes do 3D); público majoritariamente mobile |
| A2 | CTA terracota `#C8662B` com texto branco | CTA `#A9521F` (`color.action.cta`); `#C8662B` só ilustração e texto grande | `#C8662B` × branco = 3,89:1 (reprova AA em 15–16 px); `#A9521F` = 5,36:1 |
| A3 | Estados do quarto por cor (laranja/cinza/riscado) | 5 estados do C6 com pista não cromática: preço+contorno, ✓+anel duplo, selo 1–3, sem preço, tracejado+riscado+× | WCAG 1.4.1 (cor não pode ser a única pista); daltonismo |
| A4 | Busca só com número de hóspedes | Idade de cada criança na busca e no resumo | Contexto §3.2 (família em primeiro lugar); tarifa infantil depende da idade |
| A5 | Filtros sem retorno | Contagem ao vivo ("Mostrar 6 quartos") | Evita "vazio por filtros" depois de aplicar (S2) |
| A6 | Sem "Ver em lista" | Lista equivalente sempre disponível (segmento no celular, link no desktop) | Contexto §3.5; acessibilidade e pressa; fallback sem WebGL |
| A7 | Sem navegação guiada | Chips de destino (Visão geral, blocos, POIs), "Próximo quarto disponível", órbita/zoom limitados | Contexto §3.1 (navegação guiada, não drone) |
| A8 | Quarto exato implícito | Upsell explícito com taxa e explicação ("sem a taxa, você reserva a categoria") | Contexto §3.6 (venda por categoria por padrão) — S3/S7 |
| A9 | Sem resumo antes do checkout | Resumo com aviso de que o pagamento é no site do resort + estado de sucesso do redirecionamento | Confiança no handoff; o produto nunca faz checkout — S4 |
| A10 | Sem estados | Inventário: carregando/rede lenta, sem WebGL, sem disponibilidade, vazio por filtros, erro do motor, sucesso | Prompt 02, F1 item 2 |
| A11 | Sem painel do gestor | Login, modelo e plantas, mapeamento quarto ↔ nó ↔ forma, tema com alerta de contraste, motor de reservas, métricas | Missão do gestor; risco R3/R4 — alta fidelidade em S5 |

## B. Ajustes ao publicar o C1/C2 (F1)

| # | Antes (`design/tokens`, v0.1) | Agora (`contracts/design-tokens`, v0.2.0) | Por quê |
|---|---|---|---|
| B1 | `color.3d.unavailable.ring` `#9AA39E` | `#7C8580` | Contorno tracejado tinha 2,59:1 sobre o card (WCAG 1.4.11 pede 3:1); agora 3,80:1 sobre branco e 3,11:1 sobre o fill do estado |
| B2 | Pista não cromática como pseudo-token `cue` (sem `$type`) | Em `$extensions.com.hotelaria.cue` de cada estado | O formato W3C não tem tipo para texto livre; ferramentas de tokens rejeitariam |
| B3 | Foco único `#2E8FA3` | + `color.feedback.focus-ring-on-dark` (`#FFFFFF`) e `shadow.focus-on-dark` (anel duplo) | `#2E8FA3` sobre a cena `#174A3A` = 2,68:1; o anel interno branco dá 10,11:1 |
| B4 | — | `color.text.link`, `color.surface.scrim`, `typography.button/label/marker`, `size.icon`, `size.marker-min`, `breakpoint.*`, `shadow.card`, `motion.reduced-fade`, `delay` nas transições | Necessários para a especificação C2 sem valores soltos |
| B5 | Exemplo de fallback no schema: `#E9B949` → `#8A6510`, 5,3:1 (calculado à mão) | Regra normativa (OKLCH, passos de 0,02 em L, contraste truncado) com implementação de referência `tools/contrast.py`; resultado: `#95710F`, 4,51:1 (12 passos) | O número antigo não saía de nenhum algoritmo reproduzível; Backend e Frontend precisam do mesmo resultado |
| B6 | Regra de contraste só para texto branco sobre a cor | primary também precisa de 4,5:1 como texto sobre `surface.base`; CTA do tema padrão usa o token fixo `#A9521F` | primary é usado em títulos e links; a derivação automática de `#C8662B` daria `#BA5A1B` (≠ `#A9521F` aprovado) |
| B7 | Contrastes arredondados no README do design (5,4:1; 3,9:1) | Valores truncados em 2 casas (5,36:1; 3,89:1) | Arredondar para cima pode aprovar 4,496 como 4,5 |
| B8 | Schema sem limites de texto | `minLength`/`maxLength` em fontes e `logo.alt`; descrição do uso de cada campo | Evita tema que quebra layout; o schema continua só com os campos permitidos |

## C. Divergências abertas (o canvas é ilustrativo; não redesenhado nesta tarefa)

| # | Divergência | Encaminhamento |
|---|---|---|
| C1 | Preços do canvas (R$ 690, 940, 980, 1.150, 1.480, 1.890; taxa + R$ 60) vêm do mockup v0, não do seed | O seed do Backend é a fonte única; as telas implementadas mostram o que o C3 devolver. Nenhuma chave i18n contém preço |
| C2 | Nomes de categoria do canvas ("Superior Vista Piscina", "Família Térreo", "Suíte Vista Lago") diferem do plano F0 §4 (Standard Jardim, Superior Piscina, Luxo Vista Lago, Família Conjugado, Suíte Master, Acessível Térreo) | Vale o F0/seed. Atualizar o canvas na próxima revisão visual |
| C3 | Canvas mostra 3 andares (T, 1º, 2º) e 7 quartos por andar; F0 define 4 andares e 10 quartos por andar | Vale o F0. FloorSelector e FloorPlan2D são gerados do manifesto C5, então o código não depende do desenho |
| C4 | Canvas numera A201 no "1º andar" | Numeração é do seed/C5 (Backend); o Design não fixa regra |
| C5 | Telas sem alta fidelidade (F1-DES-D04): 3D no celular (T3), planta 2D no desktop (T4), Lista e Estados no desktop | **Pendência de S2/S3.** Em S1 vale a descrição de `README.md` §3 (composição de componentes existentes) |
| C6 | Porta C6 v0 não tem zoom nem progresso de carga, que o desenho usa | Pedidos de mudança ao C6 (dono: Frontend) no relatório F1-DES |
| C7 | "Dados do resort" do gestor está junto de "Modelo 3D" no canvas | S5 |
| C8 | `Mobile-Entrada`: A205 e A206 em `dimmed` mostram "R$ 890" (F1-DES-D02) | Vale o C1/C2: `dimmed` não tem preço. Corrigir o canvas em S2/S3 |
| C9 | `Mobile-Entrada`: o botão principal da barra ("Ver A202 · …") está em verde `brand.primary` (F1-DES-D02) | Vale o C2: `Button cta` (`color.action.cta`, `#A9521F`). Corrigir o canvas em S2/S3 |
| C10 | O canvas usa o anel de foco `#2E8FA3` e numera os andares sem a regra `level` 0 = térreo | Vale o C1 (`feedback.focus-ring` `#1D8397`) e o C2 |

## D. Congelamento v1.0.0 (F2)

| # | Antes (v0.2.0) | Agora (v1.0.0) | Por quê |
|---|---|---|---|
| D1 | `feedback.focus-ring` `#2E8FA3`; barra de progresso com 2,68:1 sobre `border.subtle` | `#1D8397` (mesma regra OKLCH do tema, 2 passos): 3,15:1 sobre o trilho; par no audit | F1-DES-D03; corrige a barra sem mudar código. `color.3d.available.ring` continua `#2E8FA3`. Sobre a cena, o anel externo sozinho cai de 2,68:1 para 2,28:1: ali vale `shadow.focus-on-dark`, cujo anel interno branco dá 10,11:1 |
| D2 | Cor do ícone dos botões `icon` sem token | `color.text.primary` (14,86:1 sobre branco), com par no audit | F1-DES-D06 |
| D3 | Arquivo citava "rascunho 2025" do W3C com dimensões em string | Notação declarada em `$extensions.com.hotelaria.meta.format`; strings mantidas | F1-DES-D07: o formato `{value, unit}` exigiria mudar `packages/ui/src/tokens.ts` (Frontend), que escreve o valor direto no CSS. Converter é mudança MAJOR do C1, por pedido de mudança |
| D4 | Tabela de moeda mostrava `R$ 1.234` em es | `1234 R$`, com `currencyDisplay: 'narrowSymbol'` | F1-DES-D01 / P2 |
| D5 | Térreo ambíguo entre C5 (1) e i18n (0) | `level` 0 = térreo; ≥ 1 = "Nº andar" | P1. C5, seed (Backend) e `packages/domain` (Frontend) precisam seguir a mesma regra |
| D6 | `logo.url` com `format: uri` (só URL absoluta; exemplos em `*.localhost`) | `uri-reference` com `minLength: 1`: aceita caminho relativo servido pelo app; exemplos em `/assets/<slug>/logo.svg`; C3 volta a referenciar o C1 inteiro | P4, decisão do Orquestrador |

