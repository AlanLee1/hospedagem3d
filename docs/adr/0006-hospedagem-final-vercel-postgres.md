# ADR-0006 · Hospedagem definitiva: Vercel (free) + PostgreSQL

- Status: **aceito como direção** (decisão do Alan, 2026-12-08); configuração das contas fica para depois.
- Revisado em 2026-12-08: a primeira versão usava Supabase como banco. O Alan voltou para PostgreSQL padrão, por ser mais simples de manter depois.
- Complementa ADR-0004: docker compose local continua sendo o ambiente de desenvolvimento e o GitHub (Actions, GHCR, Pages) o ambiente de teste.

## Contexto
O Alan definiu `{{HOSPEDAGEM_FINAL}}`: frontend e API na Vercel (plano gratuito) e banco PostgreSQL. Precisamos manter o dev local em Docker sem divergir do alvo.

## Opções de banco consideradas
1. Supabase (Postgres + Storage + Auth num pacote). Rápido de começar, mas puxa SDK e recursos do fornecedor para dentro do projeto.
2. **PostgreSQL padrão**, acessado só por SQL e drivers comuns, em qualquer provedor gerenciado ou no próprio container. Mais fácil de manter e de trocar de provedor.

## Decisão
- **Frontend** (`apps/guest`, `apps/widget`, `apps/admin`): build estático Vite publicado na Vercel. Nada muda no código; o build já é estático com base e URL da API configuráveis.
- **API** (`apps/api`): roda em Vercel Functions (Node) através de um entrypoint serverless fino (`api/[...path].ts` ou equivalente) que reaproveita a mesma composition root do NestJS. Regras para continuar compatível:
  - sem estado em memória entre requisições em produção (cache e sessão vão para portas externas);
  - tempo de resposta dentro do limite de execução do plano gratuito; nada de jobs longos na API (otimização de modelos 3D fica em job separado ou local);
  - o container Docker da API continua existindo para dev, CI e como plano B de hospedagem.
- **Banco:** PostgreSQL 17, opção 2. Local: Postgres no compose. Produção: Postgres gerenciado, provedor a escolher quando configurarmos as contas, acessado por `DATABASE_URL` através de um pooler em modo transação (funções serverless abrem muitas conexões curtas). Só SQL padrão e migrações versionadas no repositório; nada de SDK ou recurso proprietário de provedor. RLS (ADR-0003) com `app.tenant_id` definido por transação.
- **Armazenamento de assets:** serviço compatível com S3, provedor a definir; local é S3 local (RustFS no compose; imagem trocável por `STORAGE_IMAGE`). Mesma porta `ObjectStorage`.
- **Cache de disponibilidade:** porta `AvailabilityCache` com Redis no dev; em produção, Redis HTTP compatível com serverless (ex.: Upstash, plano gratuito) ou cache em tabela no Postgres. Decisão final quando configurarmos as contas.
- **Auth do painel:** OIDC do C4, provedor a decidir em S5.
- **Configuração:** só variáveis de ambiente (`DATABASE_URL`, `STORAGE_*`, `CACHE_URL`…), já previstas no C8.

## Consequências
- Nenhum agente cria contas, projetos ou chaves na Vercel ou em provedor de banco sem pedido do Alan (custo e credenciais são dele).
- CI ganha, quando as contas existirem, um job de deploy de preview na Vercel; até lá, Pages continua como demo.
- Limites do plano gratuito (tempo de função, banda, tamanho de modelo 3D servido) viram risco R7 monitorado; modelos `.glb` grandes ficam no storage S3 e não na Vercel.
- O plano Hobby da Vercel é restrito a uso pessoal e não comercial (termos e fair use da Vercel). Serve para teste e piloto sem cobrança; atender resorts pagantes exige o plano Pro. Planos gratuitos de Postgres gerenciado costumam ter limite de tamanho e podem suspender o banco ocioso; conferir ao escolher o provedor. Entram no risco R7.
- O mesmo banco roda igual no compose e em produção, então os testes de integração e de RLS do CI valem para o alvo.
- O documento de migração (F4) passa a ter um alvo concreto: compose → Vercel + Postgres gerenciado.
