# ADR-0005 · Runtime do backend e local da porta C7

- Status: **aceito** · 2026-12-08 (proposto pelo Backend em F1-BE)

## Contexto
NestJS 12 só existe em ESM; o typescript-eslint ainda não aceita TypeScript 7. A porta `BookingEngineGateway` é usada por `availability` e `booking-handoff`, e módulos não podem importar uns aos outros. Cada resort tem capacidades próprias no motor.

## Decisão
- TypeScript 6.0.x, NestJS 12 em ESM (NodeNext, imports `.js`), SWC para decorators nos testes; casos de uso são classes puras criadas por factory.
- Porta C7 em `apps/api/src/shared/booking-engine/` (kernel compartilhado), não dentro de um módulo.
- **Mudança no C7 (aceita):** `capabilities(resort: ResortRef)` recebe o resort.
- Ligação entre módulos só na composition root `src/bootstrap/` via portas (ex.: `RoomInventoryPort`).

## Consequências
`06-contratos.md` C7 passa a v0.1.0 com `capabilities(resort)`. Revisar a subida para TS 7 quando o typescript-eslint suportar.
