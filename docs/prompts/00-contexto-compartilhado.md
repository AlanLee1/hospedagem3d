# 00 · Contexto compartilhado (anexar a TODOS os agentes)

> Este arquivo é a fonte única de contexto do produto, dos parâmetros e dos princípios de engenharia.
> Os prompts dos agentes (01 a 05) **não repetem** este conteúdo: eles o referenciam. Sempre envie este arquivo junto com o prompt do agente.

---

## 1. Produto em uma frase

SaaS B2B, white label, que permite ao **hóspede de um resort escolher o quarto navegando no resort em 3D (WebGL)** e depois segue para o **checkout do motor de reservas que o resort já usa**.

- **Cliente pagante:** dono/gestor de resort. **Usuário final:** hóspede (família, majoritariamente mobile).
- **Segmento:** somente resorts. **Mercado inicial:** Brasil, começando por Foz do Iguaçu (turistas BR, AR e PY).
- **Papel do 3D no funil:** é a etapa **"escolha do quarto"** enriquecida. Recebe datas + ocupação, devolve categoria (ou quarto exato) ao checkout do hotel. **Nunca faz checkout.**

## 2. O que a aplicação web precisa entregar

| Superfície | Quem usa | Resumo |
|---|---|---|
| **A. App do hóspede** (host da interface 3D) | Hóspede | Página por resort (subdomínio/domínio próprio) e **widget embutível** no site do resort. Visão geral guiada, filtros no painel lateral que acendem/esmaecem quartos no 3D, planta 2D por andar/bloco com preços, card do quarto, tour do interior, comparar até 3, link compartilhável (WhatsApp), handoff para o checkout. |
| **B. Painel do gestor** (backoffice) | Gestor do resort e equipe interna | Cadastro do resort, blocos/andares/quartos, POIs (piscinas, termas, kids club…), mapeamento quarto ↔ objeto 3D ↔ planta 2D, tema (cores, fontes, logo), conexão com o motor de reservas, regras de "quarto exato" (taxa), métricas de uso e conversão. |
| **C. Site institucional B2B** (opcional, fase posterior) | Gestor visitante | Landing com demo 3D ao vivo, calculadora de ROI, agendar demo. |
| **D. Plataforma** | Time do SaaS | Serviços Docker (`docker compose`) em hospedagem local, CI/CD no GitHub, entrega de assets 3D, observabilidade, LGPD. |

## 3. Requisitos de UX não negociáveis (vindos da pesquisa)

1. **Navegação guiada, não drone:** destinos clicáveis (POIs, blocos, "próximo quarto disponível"); órbita e zoom limitados.
2. **Filtros refletem no 3D e na planta 2D** ao mesmo tempo: datas, adultos + **idade de cada criança**, preço, categoria, vista, proximidade (parque aquático, restaurante, elevador), regime de alimentação, acessibilidade, pet friendly, andar/térreo.
3. **Preço sempre visível:** "a partir de" por noite e total da estadia, sem clique extra.
4. **Mobile primeiro:** planta 2D é o padrão no celular; 3D sob demanda. Carregamento progressivo (2D antes do 3D).
5. **Saída fácil:** "Ver em lista" sempre disponível (acessibilidade e pressa).
6. **Venda por categoria** por padrão; **"escolher o quarto exato"** como upsell configurável com taxa.
7. **Estado persistente e compartilhável:** filtros e seleção na URL; voltar do checkout mantém o contexto.
8. **White label:** cores, fonte e logo do resort, sem quebrar contraste (WCAG 2.2 AA).

## 4. Artefatos de referência já existentes

- Pesquisa de UX e funil: `/mnt/project-files/pesquisa/01-analise-sites-resorts.md`
- Referências de design e direção visual: `/mnt/project-files/pesquisa/02-referencias-design-site-saas.md`
- Mockup (landing B2B + tela de busca 3D): https://claude.ai/artifact/8rGatrtV9evSTs13YLBHkL
- Direção visual do SaaS: verde-mata `#0E3B2E`, areia `#F4EFE6`, terracota `#C8662B`, azul-água `#2E8FA3` (estados do 3D), Fraunces (títulos) + Manrope (UI).
- Contratos entre agentes: `06-contratos.md`.

## 5. Parâmetros de decisão (preenchidos pelo Alan)

Nenhum agente decide estes valores sozinho. Se um parâmetro estiver `A_DEFINIR`, o agente trabalha contra a **abstração** (porta/interface) e registra a suposição no relatório. A coluna "Recomendação" é apenas ponto de partida, com o trade-off explícito.

| Parâmetro | Valor | Recomendação inicial e trade-off |
|---|---|---|
| `{{STACK_FRONTEND}}` | A_DEFINIR | React + TypeScript + Three.js via React Three Fiber, com build que gere **saída estática** (Vite, ou Next.js com `output: export`) para rodar no GitHub Pages; SSR fica para a hospedagem definitiva. Trade-off: estático simplifica a hospedagem de teste, mas as meta tags Open Graph por quarto passam a ser geradas no build ou por um serviço leve no container. R3F acelera a integração UI↔3D, mas acopla o motor 3D ao React; mitigado pela porta `SceneController` (ver 06). |
| `{{STACK_BACKEND}}` | A_DEFINIR | TypeScript (NestJS) ou .NET 8+/C#. TS: uma linguagem no time e tipos compartilháveis. .NET: tipagem forte e performance. Escolher pelo que o time domina. |
| `{{ARQUITETURA_BACKEND}}` | Monólito modular (recomendado) | Monólito modular com módulos por bounded context. Microsserviços só quando um módulo tiver carga ou ciclo de deploy próprio (KISS/YAGNI). |
| `{{BANCO_DADOS}}` | A_DEFINIR | PostgreSQL (relacional + JSONB para manifestos) + Redis para cache de disponibilidade. |
| `{{HOSPEDAGEM}}` | **Decidido:** serviços Docker com `docker compose` em hospedagem local; GitHub como ambiente de teste (Actions + GHCR + Pages) | Decisão do Alan (dez/2026). Nenhum agente provisiona nuvem. |
| `{{HOSPEDAGEM_FINAL}}` | **Decidido (direção):** Vercel (free) para front e API serverless + PostgreSQL gerenciado padrão + storage S3; provedores e contas configurados depois | Decisão do Alan (dez/2026), ADR-0006. Docker compose segue como dev. API sem estado em memória entre requisições; Postgres/S3/env vars como interfaces padrão. |
| `{{MOTOR_RESERVAS}}` | A_DEFINIR | Começar pelo motor do resort piloto (ex.: Omnibees, usado em Foz). Sempre via adaptador; nunca acoplar o domínio a um motor. |
| `{{PMS}}` | A_DEFINIR | Fora do MVP, salvo exigência do piloto. |
| `{{MODELO_PRECO_SAAS}}` | A_DEFINIR | Afeta só o painel/billing (assinatura por nº de quartos, % do upsell, ou híbrido). Backend deve isolar billing em módulo próprio. |
| `{{MULTI_TENANCY}}` | A_DEFINIR | Banco compartilhado com `tenant_id` + Row Level Security. Trade-off: menor custo e operação vs. isolamento mais fraco que schema/banco por tenant. |
| `{{IDIOMAS}}` | pt-BR, es, en | pt-BR primeiro; es e en por causa do público de Foz. |
| `{{MOEDA}}` | BRL | Exibir BRL; conversão é fora do MVP. |
| `{{FERRAMENTA_DESIGN}}` | **Decidido:** Claude Design, exportado depois para o Figcraft | Tokens sempre exportados em JSON (fonte de verdade é o C1, não a ferramenta). |
| `{{DOMINIO}}` | A_DEFINIR | Domínio do SaaS para subdomínios dos resorts e para servir o widget. |
| `{{REPOSITORIO}}` | A_DEFINIR | Monorepo (recomendado) para versionar contratos junto com quem os consome. |
| `{{RESORT_PILOTO}}` | Fictício até haver piloto | Usar um resort fictício com dados realistas (3 blocos, ~120 quartos, 6 categorias, 8 POIs). |

## 6. Princípios de engenharia (valem para todos)

- **SOLID**, com ênfase em **SRP** (um motivo para mudar por módulo) e **DIP** (o domínio não conhece framework, banco, motor de reservas nem Three.js).
- **Clean Architecture / hexagonal:** `domain` ← `application` (casos de uso) ← `adapters` (HTTP, banco, motores, 3D). Dependências apontam para dentro.
- **Clean Code:** nomes do domínio em português ou inglês, **um só idioma no código** (padrão: inglês no código, português na UI e na documentação).
- **DRY** em conhecimento, não em código parecido: uma regra de negócio vive em um lugar; contratos são a fonte única de tipos.
- **KISS / YAGNI:** a solução mais simples que cumpre o critério de pronto. Abstração só onde há variação real prevista (motor de reservas, tema, motor 3D).
- **Contract-first:** nenhum agente consome uma interface que não esteja em `06-contratos.md` (ou versionada a partir dele).
- **Decisões por trade-off:** toda escolha relevante gera um **ADR** curto (contexto, opções, decisão, consequências).
- **Testes como parte do pronto:** unidade no domínio, contrato nas fronteiras, e2e nos fluxos críticos.
- **Portão de qualidade:** toda entrega passa pelo Agente de QA antes de chegar ao Orquestrador.
- **Acessibilidade e performance são requisitos**, não polimento.

## 7. Glossário do domínio (linguagem ubíqua)

| Termo | Definição |
|---|---|
| Tenant | Um resort cliente do SaaS (ou uma rede, se `{{MULTI_TENANCY}}` permitir). |
| Resort / Bloco / Andar | Hierarquia espacial. Um resort tem blocos; um bloco tem andares. |
| Quarto (Room) | Unidade física com número, posição no 3D e na planta 2D. |
| Categoria (RoomCategory) | Tipo vendável (ex.: Luxo Vista Lago). Preço e disponibilidade vêm por categoria. |
| POI | Ponto de interesse: piscina, termas, restaurante, kids club, recepção, elevador. |
| Ocupação (Occupancy) | Adultos + lista de idades das crianças. |
| Regime (BoardType) | Café da manhã, meia pensão, pensão completa, all inclusive. |
| Busca (StaySearch) | Check-in, check-out, ocupação, filtros. |
| Seleção (Selection) | Categoria (e opcionalmente quarto exato) escolhida, com tarifa e regime. |
| Handoff | Redirecionamento (deep link) da seleção para o checkout do motor do hotel. |
| Manifesto de cena | JSON que liga o modelo 3D e a planta 2D ao domínio (ver 06). |
