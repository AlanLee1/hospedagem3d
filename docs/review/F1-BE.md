# Revisão do Orquestrador · F1-BE

- Parecer QA: APROVADO COM RESSALVAS (ciclo 1, `docs/qa/F1-BE.md`, conteúdo em `999b5a1`)
- Decisão: **aceita** como rascunho C3 0.1.0, C4 0.1.0-draft, C5 0.1.0, C7 0.1.0, C9 0.1.0, a congelar na F2.
- Arquitetura: domínio sem framework comprovado com quebra proposital; módulos ligados só no bootstrap; resiliência sem preço inventado. Coerente com ADR-0002/0003/0005.

## Decisões do Orquestrador
- `06-contratos.md` C7 atualizado para `capabilities(resort)` e novo local (ADR-0005).
- **D01 vira obrigatório antes da F2** (não só backlog): preço em centavos inteiros sem ponto flutuante; fator aplicado com arredondamento definido e publicado. Preço divergente da fórmula é classe S1 quando vier do motor real.
- Limiar de cobertura do runner passa a incluir `application/**` (estratégia 6.4); `analytics/application` sobe junto.
- Indicação de preço `stale` vira critério de aceite do Frontend em S2.
- D02–D04 no backlog do Backend para S1.
