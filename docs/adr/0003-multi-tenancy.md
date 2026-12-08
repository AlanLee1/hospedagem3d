# ADR-0003 · Multi-tenancy

- Status: **proposto** (premissa até decisão do Alan) · 2026-12-07

## Contexto
SaaS white label para resorts; poucos tenants no início; operação local em docker compose.

## Opções
1. Banco compartilhado, coluna `tenant_id` + Row Level Security no Postgres.
2. Schema por tenant.
3. Banco por tenant.

## Decisão
Opção 1. `tenantId` resolvido pelo host (`<slug>.localhost` / domínio próprio) ou pelo token do painel, nunca pelo corpo. A conexão define `app.tenant_id` por transação e as políticas RLS filtram toda tabela de tenant. Segundo tenant de teste (`resort-teste`) no seed.

## Consequências
Menor custo e migrações únicas. Isolamento depende de RLS correto: teste automatizado que tenta ler outro tenant em todo endpoint do painel é obrigatório (QA verifica). Migrar para schema por tenant depois é possível, porque o acesso já passa por repositórios.
