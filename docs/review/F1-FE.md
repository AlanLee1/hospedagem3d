# Revisão do Orquestrador · F1-FE

- Parecer QA: REPROVADO no ciclo 1 (D01, S2) → APROVADO COM RESSALVAS no ciclo 2 (`docs/qa/F1-FE.md`, commit `85f94b0`)
- Decisão: **aceita**. C6 v0.2.0 aceito; os acréscimos `onError`, `SceneLoadError` e `FocusTarget.floor` são MINOR e estão registrados no changelog do contrato.
- Arquitetura: a UI não importa `three` (import estático e dinâmico barrados no lint, com quebra proposital comprovada); tipos de API e de eventos gerados dos contratos; estado na URL; 2D/lista sem WebGL. Coerente com ADR-0001 (com R3F substituído por Three.js puro atrás da porta C6; ver abaixo) e ADR-0006 (build estático).

## Decisões do Orquestrador
- **Three.js puro em vez de R3F:** aceito. A porta C6 isola a escolha e o bundle ficou menor. Registrar no ADR-0001 quando ele for revisado (mantido pela thread do CLAUDE.md).
- **`npm audit` crítico em devDependencies via `@hey-api/openapi-ts`:** exceção temporária até a F2; o Frontend avalia atualização ou rebaixamento antes do congelamento.
- **Teste instável do guest (troca para `es` na execução completa):** vai para o Frontend se o parecer da F1-OPS confirmar.
- D05 → P4; D08 (nome acessível repete número e preço) → backlog do Design (chaves `room.a11y.*` no i18n v0.3).
