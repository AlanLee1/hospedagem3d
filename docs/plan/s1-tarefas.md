# S1 · Explorar o resort · envelopes

Entrada: contratos v1.0.0, `docs/review/F2-GATE.md`, `docs/design/` (C2). Modelo: Sonnet em todas. Fluxo: executor → QA → Orquestrador. Cada um commita só os seus arquivos, sem push.

## S1-BE
Persistência em PostgreSQL com RLS por `tenant_id` (ADR-0003; migrações idempotentes no job `migrate`, seed a partir de `apps/api/src/seed`), adaptadores em memória continuam para testes; cache de disponibilidade em Redis atrás da porta; circuit breaker no motor; readiness verifica banco e cache; planta 2D em SVG por andar gerada do seed e servida no caminho de `plan2d.url` (F2-GATE-D01); exemplos para as rotas planejadas do C3 (D03). Aceite: teste de isolamento entre tenants contra Postgres real; `compose up` saudável; contratos v1 inalterados (mudança só com pedido).

## S1-FE
Experiência de S1 conforme C2: planta primeiro e 3D sob demanda; POIs clicáveis que focam a câmera, "voltar à visão geral", navegação guiada com limites do manifesto; itens do C2 pendentes (marcadores e rótulos 3D em DOM, variante `onScene` dos chips, vista no título da planta, `state.planError`, linha de atributos da lista, skeleton com `progress-ring`); usar `plan2d.url` do manifesto quando existir; D02 e D06 do gate. Aceite: sem WebGL todas as tarefas em 2D/lista; e2e e axe verdes; JS inicial < 200 KB gzip.

## S1-OPS (após BE)
Compose e CI com Postgres/Redis de verdade (migrate, healthchecks), `EXPECT_DB_READINESS=true` no teste de reinício.

## S1-QA (após BE e FE)
Parecer S1, e2e da fatia, script k6 `tests/e2e/load/availability.js` (D07).

## Pendências vindas do S1-FE (b236280)
- Design: chaves `viewType.*` (lake|pool|garden|forest) no i18n v1.1.0; FE troca a tabela provisória `viewLabels.ts`.
- Backend: planta SVG em 2 linhas de 5 quartos com corredor (celular).
- DevOps: gerar os SVGs (`plans:export`) no build da demo e encaminhar `/assets/<slug>/plans/*` no proxy.
