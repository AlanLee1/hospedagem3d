# Exceções do `npm audit`

Política (estratégia 6.4, decisão do Orquestrador no ciclo 2 da F1-OPS):

- **Runtime e desenvolvimento:** qualquer `high` ou `critical` bloqueia o CI. Os gates são `npm run audit:deps` (só runtime) e `npm run audit:dev` (script `infra/scripts/audit-dev-check.mjs`, que olha o que aparece só com as devDependencies).
- **Exceção:** só para dependência de desenvolvimento, aprovada pelo Orquestrador, com prazo e dono, numa linha da tabela abaixo. O CI falha se um achado não estiver na tabela, se a severidade passar da aceita ou se o prazo vencer. Tire a linha quando a correção entrar.
- Runtime não tem exceção.

| Pacote | Severidade | Prazo | Dono | Motivo |
|---|---|---|---|---|

Histórico:
- 2026-12-08: `@hey-api/openapi-ts`, `@hey-api/shared`, `cross-spawn` (critical) e `@hey-api/json-schema-ref-parser`, `js-yaml` (high), prazo 2027-01-15, dono Frontend (F1-OPS-P02). Removidas no mesmo dia: o Frontend corrigiu com `overrides` no `package.json` da raiz (commit 670a1f1).
