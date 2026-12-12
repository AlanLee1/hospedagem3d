# 06 · Contratos entre agentes (C1, C2, C3, C5, C6, C7 e C8 congelados em v1.0.0)

> Fonte única das interfaces entre agentes. O dono do contrato é quem o **publica**; mudanças só entram por **pedido de mudança** ao orquestrador, com versão semântica (`MAJOR` quebra consumidor).
> Os formatos abaixo são o **esqueleto mínimo**; o agente dono detalha e versiona no repositório em `/contracts`.

---

## Estado na F2 (2026-12-09)

Congelados em **v1.0.0**: C1, C2 (S1), C3, C5, C6, C7, C8. C4 congelado em 1.0.0 (S5-BE). Rascunhos: C9, C10. As versões vigentes e o changelog ficam nos próprios arquivos em `contracts/`; onde os esqueletos abaixo divergirem, **vale o arquivo versionado**.

## Mapa de contratos

| ID | Contrato | Dono (publica) | Consumidores | Formato | Local no repo |
|---|---|---|---|---|---|
| C1 | Design tokens + tema do tenant | Design | Frontend, Backend (validação do tema) | JSON (W3C Design Tokens) + JSON Schema do tema | `/contracts/design-tokens/` |
| C2 | Especificação de componentes e telas | Design | Frontend | Markdown + canvas/Figma com estados | `/docs/design/` |
| C3 | API pública do hóspede | Backend | Frontend | OpenAPI 3.1 | `/contracts/api/guest.openapi.yaml` |
| C4 | API do painel do gestor | Backend | Frontend | OpenAPI 3.1 | `/contracts/api/admin.openapi.yaml` |
| C5 | Manifesto de cena (3D + planta 2D ↔ domínio) | Backend (schema) + Frontend (uso) | Frontend, pipeline de assets | JSON Schema | `/contracts/scene/scene-manifest.schema.json` |
| C6 | Porta do motor 3D (`SceneController`) | Frontend | Frontend (UI) | Interface TypeScript | `/contracts/scene/scene-controller.ts` |
| C7 | Porta do motor de reservas (`BookingEngineGateway`) | Backend | Backend (casos de uso) | Interface na linguagem do backend | `apps/api/src/shared/booking-engine/` (ADR-0005) |
| C8 | Contrato de runtime (env vars, health, logs, build) | DevOps | Backend, Frontend | `.env.example` + documento | `/contracts/runtime.md` |
| C9 | Eventos de analytics | Backend (schema) | Frontend (emite), Painel (lê) | JSON Schema | `/contracts/analytics/events.schema.json` |
| C10 | Embed do widget no site do resort | Frontend | Resorts (externo), DevOps (CSP/proxy) | Snippet + documento | `/contracts/embed.md` |
| C11 | Parecer de qualidade | QA | Orquestrador, agentes executores | Markdown (formato em `07-agente-qa.md`) | `/docs/qa/<tarefa>.md` |

---

## C1 · Tokens e tema do tenant

- Duas camadas: **tokens base do SaaS** (espaçamento, raio, tipografia, cores neutras, estados do 3D) e **tema do tenant** (sobrescreve um subconjunto limitado).
- O tema do tenant **só pode** alterar: `color.brand.primary`, `color.brand.accent`, `font.display`, `font.body`, `logo`, `radius.scale` (opcional).
- Regra de validação (aplicada no Backend ao salvar e no Frontend ao renderizar): contraste texto/fundo ≥ 4.5:1; se falhar, usar o par acessível mais próximo e avisar no painel.

```json
{
  "tenantId": "uuid",
  "version": 3,
  "brand": { "primary": "#0E3B2E", "accent": "#C8662B" },
  "font": { "display": "Fraunces", "body": "Manrope" },
  "logo": { "url": "https://assets.<dominio>/.../logo.svg", "alt": "Nome do resort" }
}
```

## C3 · API do hóspede (recursos mínimos)

| Método e rota | Finalidade |
|---|---|
| `GET /v1/resorts/{slug}` | Dados públicos do resort, tema, idiomas, URL do manifesto de cena |
| `GET /v1/resorts/{slug}/scene-manifest` | Manifesto de cena (C5), versionado e cacheável |
| `POST /v1/resorts/{slug}/availability-search` | Corpo: `StaySearch`. Resposta: categorias e quartos disponíveis com preço por noite, total, regimes e flag `exactRoomSelectable` |
| `GET /v1/resorts/{slug}/rooms/{roomId}` | Detalhe do quarto (fotos, m², vista, distâncias a POIs, tour) |
| `POST /v1/resorts/{slug}/handoff` | Corpo: `Selection` + `StaySearch`. Resposta: `{ checkoutUrl, expiresAt }` gerada pelo adaptador do motor |
| `POST /v1/events` | Ingestão de eventos de analytics (C9), em lote |

Regras: erros no formato RFC 9457 (Problem Details); preços em centavos inteiros + `currency`; datas ISO 8601 sem hora para estadias; `Accept-Language` controla textos.

```json
// StaySearch
{
  "checkIn": "2027-01-10",
  "checkOut": "2027-01-14",
  "occupancy": { "adults": 2, "childrenAges": [4, 9] },
  "filters": {
    "categoryIds": [], "views": ["lake"], "near": ["water-park"],
    "boardTypes": ["all-inclusive"], "accessible": false, "petFriendly": false,
    "floors": [], "priceRange": { "min": 0, "max": 250000 }
  }
}
```

## C5 · Manifesto de cena

Liga cada objeto da cena 3D e cada forma da planta 2D a uma entidade do domínio, para que o Frontend acenda/esmaeça quartos sem conhecer o modelo internamente.

```json
{
  "schemaVersion": "1.0.0",
  "resortId": "uuid",
  "assets": {
    "model": { "url": "https://assets.<dominio>/.../resort.glb", "format": "glTF-binary", "compression": ["meshopt", "ktx2"], "bytes": 18000000 },
    "lods": [{ "level": 0, "url": "..." }, { "level": 1, "url": "..." }]
  },
  "camera": { "home": { "position": [0, 120, 200], "target": [0, 0, 0] }, "limits": { "minDistance": 20, "maxDistance": 400, "minPolar": 0.2, "maxPolar": 1.3 } },
  "pois": [{ "id": "water-park", "type": "water-park", "label": { "pt-BR": "Parque aquático" }, "nodeName": "POI_WaterPark", "viewpoint": { "position": [], "target": [] } }],
  "buildings": [{ "id": "b1", "label": "Bloco A", "floors": [{ "id": "b1-f2", "level": 2, "plan2d": { "url": "https://assets.<dominio>/.../b1-f2.svg" } }] }],
  "rooms": [{ "roomId": "uuid", "number": "A-214", "categoryId": "uuid", "floorId": "b1-f2", "nodeName": "ROOM_A_214", "plan2dShapeId": "room-A-214", "walkingMinutes": { "water-park": 2, "restaurant-main": 4 } }]
}
```

Convenções obrigatórias para o modelo 3D: nomes de nó `ROOM_<número>` e `POI_<id>`; unidades em metros; eixo Y para cima; planta 2D em SVG com `id` em cada forma de quarto.

## C6 · Porta `SceneController` (Frontend)

A UI só fala com o 3D por esta interface. Isso permite trocar Three.js/R3F, testar a UI sem WebGL e oferecer o modo 2D com a mesma API.

```ts
export interface SceneController {
  load(manifest: SceneManifest, opts: { quality: 'low' | 'medium' | 'high' }): Promise<void>;
  setRoomStates(states: Record<RoomId, 'available' | 'dimmed' | 'selected' | 'compared' | 'unavailable'>): void;
  focus(target: { kind: 'poi' | 'room' | 'building' | 'home'; id?: string }, opts?: { animate: boolean }): Promise<void>;
  onRoomPicked(handler: (roomId: RoomId) => void): Unsubscribe;
  setReducedMotion(enabled: boolean): void;
  dispose(): void;
}
```

Implementações esperadas: `ThreeSceneController` (WebGL), `Plan2DSceneController` (SVG), `NullSceneController` (testes).

## C7 · Porta `BookingEngineGateway` (Backend)

```text
interface BookingEngineGateway {
  searchAvailability(resort: ResortRef, search: StaySearch): AvailabilityResult
  buildCheckoutLink(resort: ResortRef, selection: Selection, search: StaySearch): CheckoutLink
  capabilities(resort: ResortRef): { exactRoomSupported: bool, childAgesSupported: bool, boardTypesSupported: bool }
}
```

> v0.1.0 (ADR-0005): `capabilities` recebe o resort, porque cada resort tem configuração própria no motor.

Adaptadores: `FakeBookingEngine` (dados do resort fictício, usado em dev e testes de contrato), `{{MOTOR_RESERVAS}}Adapter` (real). O domínio nunca importa SDK de motor.

## C8 · Contrato de runtime

Todo serviço entrega: `Dockerfile` multi-stage reproduzível, usuário não root, e um serviço declarado no `compose.yaml` com healthcheck; `.env.example` com todas as variáveis (sem segredos); `GET /health/live` e `GET /health/ready`; logs JSON em stdout com `traceId`, `tenantId`, `level`; métricas e traces via OpenTelemetry; migrações de banco idempotentes executadas como job separado.

## C9 · Eventos de analytics (mínimo)

`scene_loaded` (tempo, qualidade, dispositivo) · `filter_changed` · `poi_focused` · `room_viewed` · `tour_opened` · `compare_opened` · `exact_room_chosen` · `share_link_created` · `handoff_started` · `fallback_list_opened` · `webgl_unavailable`.
Sem dados pessoais (LGPD): nada de nome, e-mail ou telefone; IDs de sessão anônimos.

## C10 · Embed

Snippet `<script>` + elemento `<resort3d-widget data-resort="slug" data-lang="pt-BR">`. Isolamento por Shadow DOM ou iframe (decisão do Frontend via ADR). Parâmetros de entrada aceitos por URL: `checkIn`, `checkOut`, `adults`, `childrenAges`, `room`.

---

## Processo de mudança de contrato

1. O consumidor abre um **pedido de mudança** (o quê, por quê, impacto).
2. O orquestrador aprova ou rejeita, ouvindo o dono e o QA (impacto nos testes).
3. O dono publica nova versão + changelog; mudanças `MAJOR` exigem período de convivência das duas versões.
4. Testes de contrato (ex.: Pact ou validação do OpenAPI) precisam passar nos dois lados antes do merge, e o QA verifica isso no parecer.
