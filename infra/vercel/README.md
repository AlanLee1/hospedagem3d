# Vercel · preparação (sem conta, sem chave)

Alvo de produção (ADR-0006, ajustado em 2026-12-08): front estático e API NestJS na Vercel; banco **Postgres próprio** por `DATABASE_URL`; armazenamento **S3-compatível a definir**. Nada aqui cria conta, projeto ou chave: isso é do Alan.

## Projeto 1 · app do hóspede (pronto)

`vercel.json` na raiz do repositório:

- Root Directory do projeto: a raiz do repo (o build precisa dos workspaces).
- Install `npm ci`, build `npm run build -w @resort3d/guest`, saída `apps/guest/dist`.
- Fallback SPA (`/(.*)` → `/index.html`; a Vercel serve arquivos existentes antes do rewrite).
- Cache imutável só nos `.js`/`.css` com hash em `/assets/`; os `.glb` (sem hash) revalidam.
- Variáveis (Production e Preview): `VITE_API_BASE_URL=<URL do projeto da API>`, `VITE_API_MOCK=false`, `GUEST_BASE_PATH=/`. Sem `VITE_API_BASE_URL` o build sai em modo demo (MSW), igual ao Pages.
- O `404.html` gerado para o Pages é inofensivo na Vercel.

### Link compartilhável (`/v1/resorts/{slug}/share`)

A rota é da API (HTML com Open Graph e redirecionamento ao app). O `rewrites` do `vercel.json` do guest manda tudo para `/index.html`, então `/v1/*` precisa ser roteado **antes** do fallback, de uma destas formas:

- **Origem única (recomendado, igual ao proxy local):** no `vercel.json` do guest, antes do fallback SPA, adicionar `{ "source": "/v1/:path*", "destination": "https://<URL do projeto da API>/v1/:path*" }` (e o mesmo para `/health/:path*` se for exposto). Com isso `APP_PUBLIC_URL` pode ficar vazia (a API usa a origem da requisição) e `VITE_API_BASE_URL` também.
- **Origens separadas:** o link compartilhado aponta para o domínio da API; definir `APP_PUBLIC_URL=https://<domínio do app>` (sem caminho) no projeto da API, para o redirecionamento voltar ao app, e `CORS_ORIGINS` com o domínio do app.

Atrás do rewrite a API vê o host da função; por isso, com origem única, preferir definir `APP_PUBLIC_URL` explicitamente. Cache do HTML: `public, max-age=300` (definido pela API).

## Projeto 2 · API (rascunho; código é do Backend)

A Vercel roda funções Node, não um processo que escuta porta. O DevOps **não alterou** `apps/api`; o que segue é o pedido ao Backend.

### O que o Backend precisa fazer

1. **Separar criação de app de `listen`.** `src/bootstrap/create-app.ts` já devolve `{ app, container }` sem escutar: manter assim e expor um `createHandler()` que faz `await app.init()` e devolve `app.getHttpAdapter().getInstance()` (o Express), com a instância **memorizada no escopo do módulo** (reaproveitada entre invocações quentes).
2. **Entrypoint fino** em `apps/api/api/index.ts` (pasta `api/` = convenção de funções da Vercel), com rewrite de tudo para ele:

   ```ts
   // apps/api/api/index.ts  (rascunho)
   import 'reflect-metadata';
   import type { IncomingMessage, ServerResponse } from 'node:http';
   import { createHandler } from '../src/bootstrap/serverless.js';

   const handler = createHandler(); // Promise<express.Application>, criado uma vez por instância

   export default async function (req: IncomingMessage, res: ServerResponse): Promise<void> {
     (await handler)(req, res);
   }
   ```

   ```json
   // apps/api/vercel.json  (rascunho; Root Directory do projeto = apps/api)
   {
     "$schema": "https://openapi.vercel.sh/vercel.json",
     "installCommand": "cd ../.. && npm ci --workspace @resort3d/api",
     "buildCommand": "npm run build",
     "rewrites": [{ "source": "/(.*)", "destination": "/api" }],
     "functions": { "api/index.ts": { "maxDuration": 10 } }
   }
   ```
3. **Sem estado em memória em produção:** `InMemoryAvailabilityCache` e repositórios em memória só em dev/teste. Em produção, adaptador de cache por `CACHE_URL` (Redis HTTP ou tabela no Postgres) e repositórios Postgres por `DATABASE_URL`. Escolher o adaptador no `bootstrap/` pelas variáveis, nunca por `NODE_ENV`.
4. **Conexões:** pool pequeno (1–3) por instância; se o Postgres tiver pooler em modo transação, nada de prepared statements nomeados nem `SET` de sessão (usar `SET LOCAL app.tenant_id` dentro da transação, ADR-0003).
5. **Migrações** fora da função: script `migrate` (`node dist/migrate.js`) usado pelo job `migrate` do compose e por um passo de release em produção, com `MIGRATE_DATABASE_URL` (conexão direta).
6. **Tempo de execução:** `BOOKING_ENGINE_TIMEOUT_MS × (1 + BOOKING_ENGINE_RETRIES)` + backoff abaixo do `maxDuration` da função.
7. **Health:** manter `/health/live` e `/health/ready` (C8 R5). A Vercel não usa healthcheck, mas o monitoramento externo e o compose usam.
8. **Logs:** continuar em JSON no stdout (a Vercel coleta).

### Pendências do Alan
Contas e projetos na Vercel, provedor do Postgres e do S3, domínio. Plano Hobby é só uso não comercial (resorts pagantes exigem Pro). Quando houver conta, o CI ganha um job de deploy de preview (token em GitHub Secrets).
