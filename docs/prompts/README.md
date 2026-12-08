# Prompts de orquestração · Aplicação web que hospeda a interface 3D

| Arquivo | Para quem | Conteúdo |
|---|---|---|
| `00-contexto-compartilhado.md` | Todos os agentes | Produto, requisitos de UX, parâmetros de decisão, princípios de engenharia, glossário |
| `01-orquestrador.md` | Orquestrador | Fases F0–F5, fatias verticais, dependências, metas, Definition of Done, envelope de tarefa e formato de relatório |
| `02-agente-design.md` | Design | Fluxos, telas, design system, tema white label (publica C1, C2) |
| `03-agente-frontend.md` | Frontend | App do hóspede, widget, painel, cena 3D isolada por porta (publica C6, C10) |
| `04-agente-backend.md` | Backend | Domínio, módulos, API, integração com motor de reservas (publica C3, C4, C5, C7, C9) |
| `05-agente-devops.md` | DevOps | Serviços Docker com `docker compose` local, CI e ambiente de teste no GitHub (Actions, GHCR, Pages), observabilidade, LGPD (publica C8) |
| `06-contratos.md` | Todos | Contratos entre agentes (v0, congelados na Fase 2) |
| `07-agente-qa.md` | QA | Portão de qualidade: verifica toda entrega e emite parecer antes do Orquestrador; mantém e2e, regressão, performance (publica C11) |

## Como usar

1. Preencha os parâmetros `A_DEFINIR` na seção 5 de `00-contexto-compartilhado.md` (ou deixe o Orquestrador pedir na F0).
2. Inicie o Orquestrador com `01` + `00` + `06` + os prompts `02` a `05` e `07` anexados.
3. Para cada agente, envie: o prompt dele + `00` + `06` + o envelope da tarefa gerado pelo Orquestrador.
4. Inicie o QA com `07` + `00` + `06` + `01`. Os relatórios dos agentes vão primeiro ao **QA**; só entregas com parecer APROVADO seguem ao Orquestrador, que revisa, integra, decide e libera a próxima fase.

Por que o contexto fica separado: DRY. Uma mudança de parâmetro ou de requisito é feita em um único arquivo e vale para todos os agentes.
