# Revisão do Orquestrador · F2 (gate de contratos)

- Parecer QA: APROVADO COM RESSALVAS (`docs/qa/F2-GATE.md`, sobre `71129f9`)
- Decisão: **F2 encerrada**. C1, C2 (S1), C3, C5, C6, C7, C8 em v1.0.0.
- F2-GATE-D04 (aprovação cruzada): registrada aqui. C3, C5, C6 aceitos pelo Frontend (consumidor, implementados e testados na F2); C7 pelo Backend; C8 por Backend e Frontend (testes de `infra/test` e build verdes). Revisão de C2: `docs/design/revisao-frontend.md`.
- Para S1: D01 (SVG da planta no C5), D03 (exemplos das rotas planejadas) → Backend; D02, D06 → Frontend; D05 → Design; D07 (k6) → QA antes de S2; D10, F1-FE-D08 → backlog.
- Não integrar o PR do Dependabot para PostgreSQL 18 (CI vermelho).
