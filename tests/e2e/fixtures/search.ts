import { type Page, expect } from '@playwright/test';

/** Cenário do motor aplicado dentro da página: vale igual para o mock (service worker) e para o compose. */
export type EngineMode = 'ok' | 'sold-out' | 'down' | 'slow' | 'invalid' | 'stale' | 'service-unavailable' | 'delay';

interface SentSearch {
  occupancy: { adults: number; childrenAges: number[] };
}

/**
 * Envolve `window.fetch`: registra as buscas enviadas e aplica o cenário. `ok|sold-out|down|slow|invalid`
 * usam o cabeçalho do FakeBookingEngine (no compose exige FAKE_ENGINE_SCENARIOS=enabled, como no CI);
 * `stale`, `service-unavailable` e `delay` são produzidos no navegador.
 */
export async function engine(page: Page, mode: EngineMode = 'ok') {
  await page.addInitScript((m) => {
    const real = window.fetch.bind(window);
    const sent: unknown[] = [];
    (window as unknown as { __searches: unknown[] }).__searches = sent;
    window.fetch = async (input, init) => {
      const url = input instanceof Request ? input.url : String(input);
      if (!url.endsWith('/availability-search')) return real(input, init);
      const request = new Request(input, init);
      sent.push(await request.clone().json());
      if (m === 'service-unavailable') {
        return new Response(JSON.stringify({ type: 'urn:resort3d:problem:service-unavailable', title: 'Serviço fora', status: 503, code: 'service-unavailable' }), {
          status: 503,
          headers: { 'Content-Type': 'application/problem+json' },
        });
      }
      if (m === 'stale') {
        const res = await real(request);
        return new Response(JSON.stringify({ ...(await res.json()), stale: true }), { status: res.status, headers: res.headers });
      }
      if (m === 'delay') await new Promise((r) => setTimeout(r, 5000));
      else if (m !== 'ok') request.headers.set('X-Fake-Engine-Scenario', m);
      return real(request);
    };
  }, mode);
}

export async function searches(page: Page): Promise<SentSearch[]> {
  return page.evaluate(() => (window as unknown as { __searches: SentSearch[] }).__searches);
}

/** Troca parâmetros da URL sem recarregar (mesmo caminho do voltar do navegador). */
export async function goParams(page: Page, patch: Record<string, string | null>) {
  await page.evaluate((p) => {
    const url = new URL(location.href);
    for (const [k, v] of Object.entries(p)) {
      if (v === null) url.searchParams.delete(k);
      else url.searchParams.set(k, v);
    }
    history.pushState(null, '', url);
    window.dispatchEvent(new PopStateEvent('popstate'));
  }, patch);
}

export interface RoomSets {
  matched: string[];
  dimmed: string[];
  unavailable: string[];
}

type Seen = { number: string; state: string; text: string };

function sets(rooms: Seen[]): RoomSets {
  const of = (...states: string[]) => rooms.filter((r) => states.includes(r.state)).map((r) => r.number).sort();
  return { matched: of('available'), dimmed: of('dimmed'), unavailable: of('unavailable') };
}

/** Lê os 12 andares da planta 2D. */
export async function matchedOnPlan(page: Page) {
  const all: Seen[] = [];
  for (const b of ['a', 'b', 'c']) {
    for (const f of [1, 2, 3, 4]) {
      await goParams(page, { building: b, floor: `${b}-f${f}` });
      const plan = page.getByTestId('floor-plan');
      await expect(plan).toHaveAttribute('data-floor', `${b}-f${f}`);
      await expect(plan.locator(`[data-testid^="room-${b.toUpperCase()}-${f}"][data-state]`)).toHaveCount(10);
      all.push(
        ...(await plan.locator('[data-testid^="room-"][data-state]').evaluateAll((els) =>
          els.map((e) => ({ number: e.getAttribute('data-testid')!.slice(5), state: e.getAttribute('data-state')!, text: `${e.textContent} ${e.getAttribute('aria-label')}` })),
        )),
      );
    }
  }
  return { ...sets(all), total: all.length, dimmedWithPrice: all.filter((r) => r.state === 'dimmed' && r.text.includes('R$')).map((r) => r.number) };
}

/** Lê os rótulos 3D bloco a bloco (a camada DOM recebe o mesmo mapa de estados da cena). */
export async function matchedOnScene(page: Page): Promise<RoomSets> {
  const all: Seen[] = [];
  for (const b of ['a', 'b', 'c']) {
    await page.getByTestId(`building-${b}`).click();
    const labels = page.getByTestId('scene-viewport').locator(`[data-testid^="scene-room-${b.toUpperCase()}-"]`);
    await expect(labels).toHaveCount(40);
    all.push(...(await labels.evaluateAll((els) => els.map((e) => ({ number: e.getAttribute('data-testid')!.slice(11), state: e.getAttribute('data-state')!, text: '' })))));
  }
  return sets(all);
}
