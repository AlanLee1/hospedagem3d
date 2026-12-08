# ADR-0002 · Backend como monólito modular

- Status: **aceito** (recomendação do contexto, sem objeção) · 2026-12-07

## Contexto
Um time pequeno, um piloto, carga baixa. Bounded contexts claros: tenancy, catalog, availability, booking-handoff, analytics, assets, billing (reservado).

## Opções
1. Monólito modular, um deploy, módulos com fronteiras testadas.
2. Microsserviços por contexto.

## Decisão
Opção 1. Cada módulo tem `domain/`, `application/`, `adapters/`. Módulos só se falam por application services ou eventos internos. Teste de arquitetura (dependency-cruiser) no CI impede imports cruzados e framework em `domain`.

## Consequências
Deploy e operação simples. Extrair um módulo depois exige só trocar a chamada interna por HTTP/fila, porque a fronteira já existe.
