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
