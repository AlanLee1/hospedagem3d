# Revisão do Orquestrador · F1-DES

- Parecer QA: APROVADO COM RESSALVAS (ciclo 1, `docs/qa/F1-DES.md`)
- Decisão: **aceita** como rascunho C1 v0.2.0 / C2 v0.2.0, a congelar na F2.
- Arquitetura e escopo: só campos permitidos no tema; estados do 3D fora do tema; fallback OKLCH determinístico e reproduzido em Node pelo QA. Coerente com C1 e ADRs.

## Decisões do Orquestrador
- **D01 (moeda em es/en):** usar `Intl.NumberFormat(locale, { style: 'currency', currency: 'BRL', currencyDisplay: 'narrowSymbol' })` no locale da interface; a ordem e os separadores seguem o idioma do hóspede e o símbolo é sempre `R$`. O Design atualiza `i18n-s1.md`.
- **Fixtures C1:** os `.expected.json` viram fixtures dos testes de contrato do tema no Backend e no Frontend (uma regra, dois lados).
- **Dados:** o seed do Backend é a fonte única; o canvas será alinhado depois, sem bloquear S1.

## Backlog do Design antes do congelamento F2
D01, D02 (Mobile-Entrada: dimmed sem preço, botão cta), D03 (barra de progresso ≥ 3:1), D04 (telas 390/1440 faltantes), D06, D07; pendências: revisão do Frontend, usabilidade 5 tarefas, revisão nativa es/en.
