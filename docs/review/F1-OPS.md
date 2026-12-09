# Revisão do Orquestrador · F1-OPS

- Parecer QA: REPROVADO no ciclo 1 → APROVADO COM RESSALVAS no ciclo 2 (`docs/qa/F1-OPS.md`, commit `38eb384`)
- Decisão: **aceita**. C8 0.1.1 a congelar na F2. CI verde na `main`, imagens no GHCR (públicas, aceito: o repositório é público e não há segredo nas imagens) e demo no Pages.

## Decisões
- **Audit:** nenhum critical aceito, nem em dev (estratégia 6.4). O QA/DevOps removem a possibilidade de exceção de critical em `infra/audit/exceptions.md` na F2.
- D10, D11, P04 (S4): backlog (P04 junto com P4 da lista F2).
- k6: o QA escreve `tests/e2e/load/availability.js` antes do fim de S2.
- **F1 encerrada**: todas as entregas com parecer APROVADO. Próximo: F2, gate de contratos (`docs/plan/f2-pendencias.md`).
