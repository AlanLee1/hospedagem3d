# S3 · Decidir · envelopes

Card do quarto, tour do interior, comparar até 3 com diferença de preço, "Ver em lista" equivalente. Sonnet; commit sem push.

## S3-DES
C2 v1.2.0: card/painel do quarto (preço por noite e total, regime, capacidade, m², vista, minutos a pé, fotos), tour, comparação (diferença destacada), resumo; chaves i18n; telas que faltam. Sem dados/fotos inventados: usar placeholders `[A_PREENCHER]`.

## S3-BE
`GET /v1/resorts/{slug}/rooms/{roomId}` do C3 (detalhe, distâncias aos POIs, tour como referência de assets placeholder), seed e mock (`mocks:record`).

## S3-FE (após DES e BE)
Card, tour (galeria com saída clara), comparação até 3 com estado na URL (`compare`), lista equivalente; corrigir S2-QA-D01, D02, D03.

## S3-QA
Parecer, e2e e acessibilidade da fatia.

## Ciclo 2 (QA reprovou: `docs/qa/S3.md`)

Decisões do Orquestrador:
- D02: o C5 ganha `rooms[].view` **opcional** (1.1.0, MINOR), porque a lista precisa da vista do quarto mesmo sem datas. Backend primeiro, Frontend depois.
- D07: o C2 passa a dizer que `room` na URL é o número do quarto (convenção desde a S1) e `compare` usa `roomId`.

Ordem: S3-BE (D02) e S3-DES (D07), depois S3-FE (D01, D02, D03, e D04–D06 e D08–D10 se simples), depois S3-QA.

## Escalonamento (3º ciclo reprovado)
Decisão do Orquestrador: um 4º ciclo, restrito a S3-QA-D11 (resto a 360–430 px com bandeja) e D17 (painel do quarto esconde o foco em 1024–1439 px; Esc fecha). São dois ajustes de layout com causa medida. Aceitar a fatia com S2 de acessibilidade aberto foi descartado (WCAG 2.2 AA é requisito).
