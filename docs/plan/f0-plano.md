# F0 · Plano do MVP piloto (Orquestrador)

> Status: **proposto** · 2026-12-07 · revisar quando o Alan responder aos parâmetros bloqueantes.
> Fontes: `docs/prompts/00`, `01`, `06`. Design S1 pronto em `../design/` (canvas Claude Design + FigCraft).

## 1. Parâmetros A_DEFINIR

| Parâmetro | Bloqueia? | Valor adotado (premissa até o Alan decidir) | ADR |
|---|---|---|---|
| `{{STACK_FRONTEND}}` | Sim | React + TypeScript + Vite + React Three Fiber; saída estática para o Pages | 0001 |
| `{{STACK_BACKEND}}` | Sim | TypeScript + NestJS (Node 22 LTS), monólito modular | 0001, 0002 |
| `{{BANCO_DADOS}}` | Não | PostgreSQL 17 + Redis 7 | 0001 |
| `{{MOTOR_RESERVAS}}` | Sim (só S4 real) | `FakeBookingEngine` até haver resort piloto; Omnibees como primeiro adaptador real, condicionado a relatório de viabilidade | 0005 (em S4) |
| `{{MULTI_TENANCY}}` | Sim | Banco compartilhado, `tenant_id` + Row Level Security | 0003 |
| `{{HOSPEDAGEM}}` | Decidido | docker compose local; GitHub (Actions, GHCR, Pages) como teste | 0004 |
| `{{HOSPEDAGEM_FINAL}}` | Decidido (direção) | Vercel free (front estático + API serverless) + PostgreSQL gerenciado padrão + storage S3; provedores e contas depois | 0006 |
| `{{REPOSITORIO}}` | Não | Monorepo npm workspaces; Git local agora; GitHub só com OK do Alan | 0004 |
| `{{DOMINIO}}` | Não | `*.localhost` localmente; `[A_PREENCHER]` | — |
| `{{PMS}}`, `{{MODELO_PRECO_SAAS}}` | Não | Fora do MVP; módulo `billing` só com fronteira reservada | 0002 |

## 2. Fases e dependências

| Fase | Entregas | Depende de | Duração relativa | Pronto quando |
|---|---|---|---|---|
| F0 Alinhamento | Este plano, RACI, ADR 0001–0004, backlog S1–S7, envelopes F1 | — | D0 | Parâmetros com decisão ou premissa registrada |
| F1 Fundações | Design (C1/C2 S1), Backend (domínio, C3/C4/C5/C7, fake), Frontend (esqueleto, C6, mock), DevOps (monorepo, compose, CI, C8), QA (estratégia, e2e skeleton) | F0 | D1–D5 | Cada entrega com parecer APROVADO; rascunhos em `/contracts` |
| F2 Contratos v1 (gate) | C1, C3, C5, C6, C7, C8 congelados em v1.0.0 com testes de contrato no CI | F1 | D6–D7 | Nada "em aberto" sem dono |
| F3 Fatias | S1 → S2 → S3 → S4; S5 em paralelo após S1; S6, S7 no fim | F2 | D8–D30 | Cada fatia APROVADA + DoD + demo no compose |
| F4 Endurecimento | Performance 4G, WCAG 2.2 AA, ASVS L1, carga, LGPD, backup, migração | S1–S6 | D31–D37 | Metas atendidas ou exceção do Alan |
| F5 Piloto | Instalação compose no servidor do piloto, domínio, monitoramento, rollback | F4 + resort real | D38+ | Go-live assinado |

## 3. Fatias F3 (backlog)

| # | Fatia | Critérios de aceite resumidos | Agentes |
|---|---|---|---|
| S1 | Explorar o resort | `/{slug}` abre; planta 2D interativa < 2,5 s LCP mobile; 3D sob demanda < 6 s; POIs clicáveis focam câmera; "voltar à visão geral"; sem WebGL → 2D + lista; tema do tenant aplicado | D F B O Q |
| S2 | Buscar e filtrar | Datas + adultos + idade de cada criança; filtros C3 refletem no 3D, 2D e lista (mesmo conjunto); preço por noite e total em BRL; estado na URL | D F B Q |
| S3 | Decidir | Card do quarto; tour; comparar até 3 com diferença de preço; "Ver em lista" equivalente | D F B Q |
| S4 | Fechar | `POST /handoff` → `checkoutUrl` via gateway (fake); volta do checkout restaura estado; link WhatsApp com Open Graph | F B O Q |
| S5 | Painel mínimo | Login; dados do resort; tema com alerta de contraste; upload modelo + manifesto; mapeamento quarto ↔ nó ↔ forma com validação; isolamento entre tenants testado | D F B O Q |
| S6 | Widget + analytics | Snippet C10; eventos C9 em lote sem PII; métricas de funil | F B O Q |
| S7 | Quarto exato | Política de taxa no painel; seleção no 3D; repasse ao motor se `exactRoomSupported` | D F B Q |

## 4. Resort fictício (dados de seed, compartilhados por todos)

"Resort Demo" (`slug: resort-demo`), Foz do Iguaçu. 3 blocos (A, B, C), 4 andares cada, 10 quartos por andar = **120 quartos**. 6 categorias: Standard Jardim, Superior Piscina, Luxo Vista Lago, Família Conjugado, Suíte Master, Acessível Térreo. 8 POIs: recepção, piscina principal, parque aquático, termas, kids club, restaurante principal, spa, elevadores. Preços e textos são ilustrativos (`[A_PREENCHER]` para marketing). Segundo tenant `resort-teste` (12 quartos) só para isolamento. A fonte única desses dados é o seed do backend (`FakeBookingEngine` + migração), consumido também pelo mock do frontend.

## 5. RACI

R = executa, A = responde, C = consultado, I = informado. Orquestrador (Or) é A em tudo e só aceita o que tem parecer do QA.

| Item | Design | Frontend | Backend | DevOps | QA | Or |
|---|---|---|---|---|---|---|
| C1 tokens/tema, C2 telas | R | C | C | I | C | A |
| C3/C4 OpenAPI, C5 schema, C7, C9 | I | C | R | I | C | A |
| C6 SceneController, C10 embed | C | R | I | C | C | A |
| C8 runtime, compose, CI | I | C | C | R | C | A |
| E2E, regressão, parecer (C11) | I | C | C | C | R | A |
| ADRs | C | C | C | C | I | R/A |

## 6. Riscos monitorados

| # | Risco | Dono | Gatilho | Mitigação |
|---|---|---|---|---|
| R1 | Motor de reservas sem API/deep link com parâmetros | Backend | Relatório de viabilidade negativo | Deep link sem preço em tempo real ou importação periódica; decisão do Alan |
| R2 | Modelo 3D pesado para mobile | Frontend | Modelo nível 0 > 15 MB ou < 30 fps em "low" | LOD, Meshopt/KTX2, 2D como padrão no mobile |
| R3 | Mapeamento manual demorado | Design/Frontend | > 2 h por resort de 120 quartos | Convenção `ROOM_<n>`/`room-<n>` com vínculo automático + lista de pendências |
| R4 | Tema quebrando contraste | Design | Tema reprova 4.5:1 | Ajuste OKLCH automático (C1) + alerta no painel |
| R5 | Vazamento entre tenants | Backend/QA | Teste de isolamento falha | RLS + `tenantId` só do host/token + teste em todo endpoint |
| R6 | Ambiente do PC | DevOps | — | Resolvido: Docker Engine no WSL2 Ubuntu-24.04 e gh CLI instalados (2026-12-08) |
| R7 | Limites dos planos gratuitos da Vercel e do Postgres gerenciado (tempo de função, banda, tamanho do .glb e do banco, uso não comercial do Hobby) | DevOps/Backend | Função > limite, modelo > limite de banda ou piloto pagante | API sem estado e rápida; modelos no storage S3; Vercel Pro ao cobrar; plano B: container da API em outro host |

## 7. Regras de fluxo

Agente → relatório → QA (parecer C11 em `docs/qa/`) → Orquestrador. Máximo 3 ciclos reprovados; depois escala. Toda decisão entre agentes vira ADR em `docs/adr/`.
