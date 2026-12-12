# apps/api · API do Resort 3D

Monólito modular NestJS (ADR-0001/0002). Contratos que esta API publica: C3 `contracts/api/guest.openapi.yaml`, C4 (1.0.0) `contracts/api/admin.openapi.yaml`, C5 `contracts/scene/scene-manifest.schema.json`, C7 `src/shared/booking-engine/booking-engine.gateway.ts`, C9 `contracts/analytics/events.schema.json`.

## Comandos (da raiz do monorepo)

| Comando | O que faz |
|---|---|
| `npm run dev -w apps/api` | API em `http://localhost:3000` com recarga |
| `npm run build -w apps/api` e `npm start -w apps/api` | Compila para `dist/` e roda |
| `npm test -w apps/api` | Todos os testes + cobertura de domínio e aplicação (falha abaixo de 80 %) |
| `npm run lint -w apps/api` | ESLint + lint do OpenAPI (Redocly) + regras de arquitetura (dependency-cruiser) |
| `npm run typecheck -w apps/api` | `tsc --noEmit` |
| `npm run seed:manifest -w apps/api` | Gera `contracts/scene/examples/*.manifest.json` a partir do seed |
| `npm run seed:manifest:check -w apps/api` | Falha se os exemplos estiverem desatualizados (CI) |
| `npm run migrate -w apps/api` | Migrações + seed no banco de `MIGRATE_DATABASE_URL`/`DATABASE_URL` (na imagem: `node dist/migrate.js`) |
| `npm run test:integration -w apps/api` | Isolamento entre tenants contra Postgres real (ver abaixo) |
| `npm run plans:export -w apps/api -- <dir>` | Grava as plantas SVG como arquivos estáticos (caminho relativo = a partir da raiz do repositório) |

## Persistência, cache e resiliência

- Sem `DATABASE_URL`, os repositórios são em memória (dev e testes). Com ela, Postgres: migrações em `src/shared/db/migrations/` (aplicadas em ordem, uma vez), seed recarregado a cada execução do job (substitui o catálogo dos tenants do seed; eventos não são tocados).
- RLS por tenant (ADR-0003): cada consulta roda numa transação com `SET LOCAL ROLE resort3d_app` e `app.tenant_id`. O usuário de `DATABASE_URL` precisa ser membro desse papel (a migração concede ao usuário que a executa; se forem usuários diferentes, `GRANT resort3d_app TO <usuário da API>`). As únicas leituras sem tenant são as funções `resolve_tenant_by_slug`/`_by_host`.
- Sem `CACHE_URL`, cache em memória; com ela, Redis. Falha do cache vira consulta direta ao motor (e `/health/ready` 503).
- Circuit breaker por resort: abre após 5 falhas seguidas, por 30 s, devolve o mesmo tipo de erro (o preço `stale` continua valendo) e então testa uma chamada. Estado por processo.
- `/health/ready` verifica `database` (alcançável e migrado) e `cache`.
- Plantas 2D: `GET /assets/{slug}/plans/{andar}.svg` (o `plan2d.url` do manifesto), uma forma por quarto com `id="room-<número>"`, duas fileiras e um corredor.
- Handoff: `POST /v1/resorts/{slug}/handoff` valida a seleção no catálogo do resort, reconfere a disponibilidade (nunca com preço só em cache), aplica a política de quarto exato e devolve `{checkoutUrl, expiresAt}` do motor (409 `selection-unavailable`, 502/503/504 do motor). O link nunca é registrado em log.
- Compartilhar: `GET /v1/resorts/{slug}/share?room=A-101&checkIn=...&lang=pt-BR` devolve HTML mínimo com Open Graph e redirecionamento ao app (ADR-0007); só `checkIn`, `checkOut`, `adults`, `childrenAges`, `room` e `lang` passam, validados.
- Detalhe do quarto: `GET /v1/resorts/{slug}/rooms/{roomId}` (404 para quarto de outro resort). Sem fotos nem tour reais: `tour.status: placeholder` com referências `[A_PREENCHER]`.

Teste de integração (banco descartável: o schema `public` é recriado):

```sh
docker run -d --rm -p 127.0.0.1:55432:5432 -e POSTGRES_PASSWORD=test postgres:17.12-alpine3.24
TEST_DATABASE_URL=postgres://postgres:test@127.0.0.1:55432/postgres npm run test:integration -w apps/api
# opcional: TEST_CACHE_URL=redis://127.0.0.1:56379/0
```

## Estrutura

```
src/
  modules/<contexto>/{domain,application,adapters}   tenancy, catalog, availability, booking-handoff, analytics, assets
  shared/kernel/          value objects (Money, DateRange, Occupancy, ...), sem dependências
  shared/booking-engine/  porta C7, resiliência (timeout + retry + circuit breaker) e FakeBookingEngine
  shared/db/, cache/      conexão Postgres com RLS, migrações SQL, cliente Redis
  shared/http/            logs JSON, contexto da requisição, Problem Details
  seed/                   fonte única dos dados de resort-demo e resort-teste
  bootstrap/              composition root: único lugar que conhece todos os módulos
```

Módulos não importam uns aos outros; o `bootstrap/` liga o serviço público de um módulo à porta de outro.

## Variáveis de ambiente

| Variável | Padrão | Uso |
|---|---|---|
| `PORT` | `3000` | Porta HTTP |
| `DATABASE_URL` | vazio (memória) | Postgres da API |
| `MIGRATE_DATABASE_URL` | `DATABASE_URL` | Conexão direta do job de migração |
| `CACHE_URL` | vazio (memória) | `redis://` ou `rediss://` |
| `LOG_LEVEL` | `info` | `debug`, `info`, `warn`, `error` |
| `CORS_ORIGINS` | vazio (CORS desligado) | Origens permitidas, separadas por vírgula |
| `APP_PUBLIC_URL` | vazio (origem da própria requisição) | Origem do app do hóspede (`https://app.exemplo.com`, sem caminho) usada no `og:url` e no redirecionamento de `GET /v1/resorts/{slug}/share` |
| `BOOKING_ENGINE_TIMEOUT_MS` | `3000` | Tempo limite por chamada ao motor |
| `BOOKING_ENGINE_RETRIES` | `1` | Novas tentativas da busca (só quando o motor responde indisponível) |
| `BOOKING_ENGINE_BACKOFF_MS` | `100` | Espera da 1ª nova tentativa (dobra a cada uma) |
| `AVAILABILITY_CACHE_TTL_SECONDS` | `60` | Cache fresco por tenant + resort + datas + ocupação |
| `AVAILABILITY_CACHE_STALE_SECONDS` | `1800` | Até quando o último preço serve como `stale: true` se o motor falhar |
| `FAKE_ENGINE_LATENCY_MS` | `80` | Latência simulada do motor fake |
| `FAKE_ENGINE_SLOW_LATENCY_MS` | `5000` | Latência do cenário `slow` |
| `FAKE_ENGINE_FAILURE_RATE` | `0` | Probabilidade (0–1) de 503 aleatório |
| `FAKE_ENGINE_SCENARIO` | `ok` | Cenário padrão: `ok`, `slow`, `down`, `invalid`, `sold-out` (aceita `normal`, `lento`, `fora-do-ar`, `dados-invalidos`, `esgotado`) |
| `FAKE_ENGINE_SCENARIOS` | `disabled` | `enabled` aceita o cabeçalho `X-Fake-Engine-Scenario` por requisição. Só em perfis de teste |

Health: `GET /health/live`, `GET /health/ready`. Logs: uma linha JSON por evento no stdout, com `traceId` (de `traceparent`, `X-Request-Id` ou gerado) e `tenantId`; corpo de requisição e URL bruta nunca são registrados (o log de acesso usa o campo `route`, com o modelo da rota).

## Motor fake (para QA e Frontend)

Determinístico: mesmas datas e ocupação, mesmos quartos livres e preços. Preços ilustrativos (`[A_PREENCHER]` com tarifas reais).

- Noite reservada: `fnv1a("<roomId>|<AAAA-MM-DD>") % 100 < occupancyPercent` (25 no resort-demo, 40 no resort-teste).
- Preço por noite: diária do quarto arredondada (abaixo);
  + `extraAdultNightly` por adulto além de 2; crianças 0–5 grátis, 6–11 `childNightly`, 12–17 `extraAdultNightly`;
  + suplemento do regime × adultos + metade do suplemento (meio centavo arredonda para cima) × crianças de 6–17 (café da manhã = 0).
- **Arredondamento** (todo valor é inteiro em centavos, sem ponto flutuante):
  - `fator` em décimos de milésimo = percentual de fim de semana × percentual de temporada: sexta e sábado `120`, senão `100`; janeiro, julho e dezembro `115`, senão `100`. Resulta em `10000`, `11500`, `12000` ou `13800`.
  - `diária = ⌊(baseNightly × fator + 500000) / 1000000⌋ × 100`, ou seja, o real inteiro mais próximo, com o meio exato para cima. Só a diária do quarto é arredondada; extras e regime somam inteiros.
  - Exemplo: Superior Piscina, quinta 2027-01-07: `89000 × 11500 = 1023500000` → 102 350 centavos → **102 400** (R$ 1.024,00).
- Total = soma das noites (já arredondadas; o total não é arredondado de novo). Implementação e tarifas: `src/shared/booking-engine/fake/fake-pricing.ts` e `src/seed/resort-*.ts`.
- Cenários `down` (503), `invalid` (preço ausente/negativo → 502) e `slow` (→ 504 pelo tempo limite) nunca devolvem preço. Uma falha real do motor com cache ainda válido responde `stale: true`; cenários escolhidos pelo cabeçalho usam cache separado, então o erro nunca é mascarado.

## Painel do gestor (C4, S5-BE)

`/admin/v1/*`, contrato `contracts/api/admin.openapi.yaml` 1.0.0, decisões no ADR-0008. Token Bearer (JWT OIDC por JWKS em produção); em dev e testes, `ADMIN_AUTH_DEV=enabled` e `POST /admin/v1/dev/token {"tenant":"resort-demo","role":"manager"}` emitem tokens locais. O tenant vem do token. Teste do isolamento em toda operação: `test/helpers/admin-isolation.suite.ts` (roda em memória em `test/api/` e contra Postgres em `test/db/`). Upload com RustFS real: `test/storage/` (`TEST_STORAGE_ENDPOINT`, `TEST_STORAGE_ACCESS_KEY`, `TEST_STORAGE_SECRET_KEY`; `npm run test:integration` roda `test/db` e `test/storage`).
