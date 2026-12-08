# ADR-0006 · Hospedagem definitiva: Vercel (free) + Supabase

- Status: **aceito como direção** (decisão do Alan, 2026-12-08); configuração das contas fica para depois.
- Complementa ADR-0004: docker compose local continua sendo o ambiente de desenvolvimento e o GitHub (Actions, GHCR, Pages) o ambiente de teste.

## Contexto
O Alan definiu `{{HOSPEDAGEM_FINAL}}`: frontend e API na Vercel (plano gratuito) e banco no Supabase. Precisamos manter o dev local em Docker sem divergir do alvo.

## Decisão
- **Frontend** (`apps/guest`, `apps/widget`, `apps/admin`): build estático Vite publicado na Vercel. Nada muda no código; o build já é estático com base e URL da API configuráveis.
- **API** (`apps/api`): roda em Vercel Functions (Node) através de um entrypoint serverless fino (`api/[...path].ts` ou equivalente) que reaproveita a mesma composition root do NestJS. Regras para continuar compatível:
  - sem estado em memória entre requisições em produção (cache e sessão vão para portas externas);
  - tempo de resposta dentro do limite de execução do plano gratuito; nada de jobs longos na API (otimização de modelos 3D fica em job separado ou local);
  - o container Docker da API continua existindo para dev, CI e como plano B de hospedagem.
- **Banco:** Supabase Postgres. Local: Postgres 17 no compose, com as mesmas migrações. RLS (ADR-0003) é nativo no Supabase; a conexão da API usa o pooler do Supabase (modo transação) e define `app.tenant_id` por transação.
- **Armazenamento de assets:** Supabase Storage pela API compatível com S3; local continua MinIO. Mesma porta `ObjectStorage`.
- **Cache de disponibilidade:** porta `AvailabilityCache` com Redis no dev; em produção, Redis HTTP compatível com serverless (ex.: Upstash, plano gratuito) ou cache em tabela no Postgres. Decisão final quando configurarmos as contas.
- **Auth do painel:** Supabase Auth é o candidato natural para o OIDC do C4; decidir em S5.
- **Configuração:** só variáveis de ambiente (`DATABASE_URL`, `STORAGE_*`, `CACHE_URL`…), já previstas no C8.

## Consequências
- Nenhum agente cria contas, projetos ou chaves na Vercel/Supabase sem pedido do Alan (custo e credenciais são dele).
- CI ganha, quando as contas existirem, um job de deploy de preview na Vercel; até lá, Pages continua como demo.
- Limites do plano gratuito (tempo de função, banda, tamanho de modelo 3D servido) viram risco R7 monitorado; modelos `.glb` grandes podem precisar ficar no Supabase Storage e não na Vercel.
- O plano Hobby da Vercel é restrito a uso pessoal e não comercial (termos e fair use da Vercel). Serve para teste e piloto sem cobrança; atender resorts pagantes exige o plano Pro. O Supabase gratuito pausa o projeto após uma semana sem atividade e limita o banco a 500 MB por projeto. Os dois entram no risco R7.
- O documento de migração (F4) passa a ter um alvo concreto: compose → Vercel + Supabase.
