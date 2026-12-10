# S2 · Buscar e filtrar · envelopes

Datas + adultos + idade de cada criança; filtros acendem/esmaecem quartos no 3D, na planta e na lista; preço por noite e total. Sonnet em todas. Commit sem push.

## S2-DES
C2 v1.1.0: busca (datas, hóspedes com idade), painel/folha de filtros com contagem ao vivo, estados vazio/sem disponibilidade/`stale`; `viewType.*` no i18n v1.1.0; registrar D06 da S1. Telas de F1-DES-D04 que S2 precisa.

## S2-BE
Filtros do C3 completos e determinísticos (conferir com o Design quais existem), contagem de resultados; C3 1.1.0 documenta 503 `service-unavailable` (S1-D07).

## S2-FE (após DES)
Formulário de busca e filtros conforme C2 v1.1.0; estado na URL; um único mapa `roomId → estado` para 3D, 2D e lista; indicação de preço `stale` (revisão F1-BE); trocar `viewLabels.ts` por i18n.

## S2-OPS
Só se BE/FE pedirem. ## S2-QA: parecer, e2e, volta da busca (DS-01 a DS-10).
