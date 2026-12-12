# apps/guest — explorador do hóspede (F1)

Vite + React + TS. Rota `/:slug`; a busca vive na URL (`checkIn`, `checkOut`, `adults`, `childrenAges`, `category`, `room`, `compare`, `view=plan|3d|list`, `building`, `floor`, `place`, `lang`).

## Variáveis (build)
| Variável | Padrão | Efeito |
|---|---|---|
| `GUEST_BASE_PATH` | `/` | base do Vite (GitHub Pages: `/<repo>/`); gera `404.html` para SPA |
| `VITE_API_BASE_URL` | vazio | API real; se definida, o mock (MSW) sai do bundle |
| `VITE_API_MOCK` | `true` sem API | força mock ligado/desligado |
| `VITE_ASSET_BASE_URL` | base do app | origem dos `.glb` (URLs relativas do manifesto C5) |
| `VITE_DEFAULT_SLUG` | `resort-demo` | destino de `/` |

## Scripts
- `npm run dev` · `npm run build` · `npm run preview` (porta 4173)
- `npm test` (vitest + MSW node, cobertura) · `npm run lint` · `npm run typecheck`
- `npm run mocks:record` — regrava as fixtures a partir de `apps/api/dist` (rode `npm run build -w @resort3d/api` antes)
- `npm run models:generate` — modelos glTF sintéticos (caixas) em `public/assets/`
- `npm run measure:bundle` — gzip do JS inicial (API e demo) → `bundle-report.json`
- `npm run measure:spike` — Edge/Chrome headless (playwright-core) sobre `dist/` → `spike-report/`

## Mock (só builds demo)
`?mockScenario=down|sold-out|slow` força cenários do motor fake; `?mockHandoff=down|sold-out|invalid|slow` só no link de checkout (S4, a busca segue normal). Links de checkout só existem para as ofertas gravadas; as demais dão 503 `mock-not-recorded`, explicado no resumo. O mock só responde às buscas gravadas; outra busca devolve 503 `urn:resort3d:problem:mock-not-recorded`.

## Medições QA
Marks `r3d:plan2d-interactive`, `r3d:scene-requested`, `r3d:scene-ready`; `?perf=1` expõe `window.__r3dPerf.summary()`; seletores `data-testid="room-<número>"` e `poi-<id>`.
