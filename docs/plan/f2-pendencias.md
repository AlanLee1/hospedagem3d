# F2 · Pendências para congelar contratos v1.0.0

Decisões do Orquestrador (2026-12-08), a aplicar pelos donos antes do gate:

| # | Tema | Decisão | Dono |
|---|---|---|---|
| P1 | Nível do térreo (C5 diz 1, i18n diz 0) | `level` no C5 é ordinal com **0 = térreo**; UI mostra "Térreo" para 0 e "Nº andar" para ≥ 1. Seed e manifestos regenerados. | Backend (C5), Frontend, Design (i18n) |
| P2 | Moeda em es/en | Mantém D01: `Intl` no locale do hóspede com `narrowSymbol` (es → "1234 R$" é aceito). Design corrige a tabela do `i18n-s1.md`. | Design |
| P3 | Preço do fake em ponto flutuante (F1-BE-D01) | Centavos inteiros, arredondamento publicado. Bloqueia F2. | Backend |
| P4 | `logoUrl` das fixtures aponta para `*.localhost` inexistente | Seed usa caminho relativo servido pelo proxy/storage; fixtures regravadas. | Backend, Frontend |
| P5 | C7 `capabilities(resort)` | Feito em `06-contratos.md` (ADR-0005). | — |
| P6 | Cobertura inclui `application/**` | Limiar do runner atualizado. | Backend |
| P7 | Backlog Design D01–D04 de F1-DES | Antes do congelamento C1/C2. | Design |
- F1-OPS-D09 corrigido no commit 138369e (ADR-0004, prompts 04 e 05 citam RustFS). Fechar no reteste.
