import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { FAMILY, renderApp, renderPage, tile, setupMockServer, WEBGL } from './helpers';

setupMockServer();

describe('S1 · /:slug against the MSW mock (recorded from the API)', () => {
  it('E0 without dates: tenant theme, no-dates banner, plan of the ground floor without prices', async () => {
    renderPage('/resort-demo');
    await waitFor(() => expect(tile('A-101')).not.toBeNull());
    expect(screen.getByTestId('banner-no-dates').textContent).toContain('Escolha as datas');
    expect(screen.getByRole('img', { name: 'Resort Demo' })).toBeTruthy();
    expect(document.documentElement.style.getPropertyValue('--color-brand-primary')).toBe('#0E3B2E');
    expect(document.querySelectorAll('[data-testid^="room-A-1"]')).toHaveLength(10);
    expect(tile('A-101')!.getAttribute('aria-label')).toMatch(/escolha as datas para ver o preço/);
    expect(screen.queryByRole('region', { name: 'Ação principal' })).toBeNull();
    expect(screen.getByRole('list', { name: 'O que cada marca significa' }).children).toHaveLength(5);
    expect(screen.getByTestId('poi-water-park')).toBeTruthy();
  });

  it('with dates: prices from C3, sold-out rooms, selection in the URL and the action bar', async () => {
    const user = userEvent.setup();
    renderPage(`/resort-demo?${FAMILY}&floor=b-f2`);
    await waitFor(() => expect(document.querySelector('[data-testid^="room-B-2"][data-state="available"]')?.getAttribute('aria-label')).toMatch(/R\$/));
    const states = [...document.querySelectorAll('[data-testid^="room-B-2"]')].map((g) => g.getAttribute('data-state'));
    expect(states).toContain('unavailable');
    const free = [...document.querySelectorAll<SVGGElement>('[data-testid^="room-B-2"][data-state="available"]')][0]!;
    await user.click(free);
    const number = free.getAttribute('data-testid')!.replace('room-', '');
    await waitFor(() => expect(new URLSearchParams(location.search).get('room')).toBe(number));
    expect(tile(number)!.getAttribute('aria-pressed')).toBe('true');
    const bar = screen.getByRole('region', { name: 'Ação principal' });
    expect(within(bar).getByRole('button', { name: /^Ver / }).textContent).toMatch(new RegExp(`Ver ${number} · R\\$`));
    expect(within(bar).getByRole('button', { name: /^Ver / }).textContent).toMatch(/no total/);
  });

  it('floor selector and place chips drive the plan through the URL', async () => {
    const user = userEvent.setup();
    renderPage(`/resort-demo?${FAMILY}`);
    await waitFor(() => expect(tile('A-101')).not.toBeNull());
    await user.click(screen.getByRole('radio', { name: /2º andar/ }));
    await waitFor(() => expect(tile('A-301')).not.toBeNull());
    expect(new URLSearchParams(location.search).get('floor')).toBe('a-f3');
    await user.click(screen.getByRole('button', { name: 'Bloco C' }));
    await waitFor(() => expect(tile('C-101')).not.toBeNull());
    await user.click(screen.getByTestId('poi-kids-club'));
    expect(new URLSearchParams(location.search).get('place')).toBe('kids-club');
    expect(screen.getByText(/Kids club a \d+ min/)).toBeTruthy();
    await waitFor(() => expect(screen.getByTestId('announcer').textContent).toBe('Mostrando Kids club'));
  });

  it('list view: same states, lowest price first, sold out last; emits fallback_list_opened', async () => {
    const user = userEvent.setup();
    window.__r3dAnalytics = [];
    renderPage(`/resort-demo?${FAMILY}`);
    await waitFor(() => expect(tile('A-101')).not.toBeNull());
    await user.click(screen.getByRole('radio', { name: 'Lista' }));
    const cards = await screen.findAllByRole('article');
    const prices = cards.map((c) => c.textContent ?? '');
    expect(prices[0]).toMatch(/R\$/);
    expect(prices.at(-1)).toMatch(/Esgotado nessas datas/);
    expect(screen.getByRole('heading', { level: 2 }).textContent).toMatch(/\d+ quartos em \d+ categorias/);
    expect(window.__r3dAnalytics!.map((e) => e.name)).toContain('fallback_list_opened');
    await user.click(within(cards[0]!).getByRole('button', { name: 'Ver na planta' }));
    await waitFor(() => expect(new URLSearchParams(location.search).get('view')).toBe('plan'));
    expect(new URLSearchParams(location.search).get('room')).toMatch(/^[A-C]-\d+$/);
  });

  it('second tenant: contrast fallback applied and the no-availability state with "see the map anyway"', async () => {
    const user = userEvent.setup();
    renderPage(`/resort-teste?${FAMILY}`);
    await screen.findByTestId('state-no-availability');
    expect(document.documentElement.style.getPropertyValue('--color-brand-primary')).toBe('#227A64');
    expect(document.documentElement.style.getPropertyValue('--color-action-cta')).toBe('#95710F');
    await user.click(screen.getByRole('button', { name: 'Ver a planta mesmo assim' }));
    await waitFor(() => expect(tile('A-101')?.getAttribute('data-state')).toBe('unavailable'));
  });

  it('engine down: error state keeps the search in the URL and shows the Problem code', async () => {
    renderPage(`/resort-demo?${FAMILY}`, { scenario: 'down' });
    const view = await screen.findByTestId('state-engine-error');
    expect(view.textContent).toContain('booking-engine-unavailable');
    expect(location.search).toContain('checkIn=2027-01-10');
    expect(document.activeElement).toBe(within(view).getByRole('heading', { level: 1 }));
  });

  it('unknown resort: not-found page with the SaaS theme', async () => {
    renderPage('/nao-existe');
    await screen.findByTestId('state-not-found');
    expect(document.documentElement.style.getPropertyValue('--color-brand-primary')).toBe('');
  });

  it('invalid stay params fall back to E0 and say so', async () => {
    renderPage('/resort-demo?checkIn=2027-01-14&checkOut=2027-01-10');
    await screen.findByTestId('banner-invalid-params');
    expect(screen.queryByTestId('banner-no-dates')).toBeNull();
  });

  it('language switch rewrites lang in the URL, <html lang> and every text (es)', async () => {
    const user = userEvent.setup();
    renderPage(`/resort-demo?${FAMILY}`);
    await waitFor(() => expect(tile('A-101')).not.toBeNull());
    await user.click(screen.getByRole('button', { name: /Idioma/ }));
    await user.click(screen.getByRole('menuitemradio', { name: 'Español' }));
    await waitFor(() => expect(document.documentElement.lang).toBe('es'));
    expect(new URLSearchParams(location.search).get('lang')).toBe('es');
    await waitFor(() => expect(screen.getByRole('radio', { name: 'Plano' })).toBeTruthy());
    await waitFor(() => expect(tile('A-103')?.getAttribute('aria-label')).toMatch(/^A-103, .*Habitación A-103/));
  });

  it('without WebGL: warning banner, 3D aria-disabled with reason, webgl_unavailable emitted', async () => {
    window.__r3dAnalytics = [];
    renderPage('/resort-demo?view=3d');
    await screen.findByTestId('banner-no-webgl');
    const radio = screen.getByRole('radio', { name: /3D/ });
    expect(radio.getAttribute('aria-disabled')).toBe('true');
    expect(radio.getAttribute('aria-describedby')).toBe('r3d-no-webgl-short');
    expect(screen.getByRole('radio', { name: 'Planta' }).getAttribute('aria-checked')).toBe('true');
    expect(window.__r3dAnalytics!.find((e) => e.name === 'webgl_unavailable')?.properties).toEqual({ reason: 'unsupported' });
  });

  it('WCAG 2.5.3 (F1-FE-D01) and one h1 (F1-FE-D04): accessible names start with the visible text', async () => {
    renderPage(`/resort-demo?${FAMILY}&floor=b-f2`);
    await waitFor(() => expect(document.querySelector('[data-testid^="room-B-2"][data-state="available"]')).not.toBeNull());
    for (const g of document.querySelectorAll<SVGGElement>('[data-testid^="room-"]')) {
      const visible = [...g.querySelectorAll('text')].map((t) => t.textContent).filter((x) => x && /[\p{L}\p{N}]/u.test(x));
      expect(g.getAttribute('aria-label')!.startsWith(visible.join(', '))).toBe(true);
    }
    const lang = screen.getByRole('button', { name: /^PT, Idioma: Português$/ });
    expect(lang.textContent).toBe('PT');
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('heading', { level: 1, name: 'Resort Demo' })).toBeTruthy();
  });

  it('lg+ uses the `two` ViewModeSwitch (3D, Planta 2D); the list stays in the header link (F1-FE-D07)', async () => {
    const original = window.matchMedia;
    window.matchMedia = ((query: string) => ({ matches: query === '(min-width: 1024px)', media: query, addEventListener: () => undefined, removeEventListener: () => undefined })) as unknown as typeof window.matchMedia;
    try {
      const user = userEvent.setup();
      renderPage(`/resort-demo?${FAMILY}&view=list`, { caps: WEBGL });
      const group = await screen.findByRole('radiogroup', { name: 'Como ver o resort' });
      expect(within(group).getAllByRole('radio').map((r) => r.textContent)).toEqual(['3D', 'Planta 2D']);
      expect(within(group).getAllByRole('radio').map((r) => r.getAttribute('tabindex'))).toEqual(['0', '-1']);
      await user.click(within(group).getByRole('radio', { name: 'Planta 2D' }));
      await waitFor(() => expect(new URLSearchParams(location.search).get('view')).toBe('plan'));
      expect(screen.getByRole('button', { name: 'Ver em lista' })).toBeTruthy();
    } finally {
      window.matchMedia = original;
    }
  });

  it('the App redirects "/" to the default resort', async () => {
    renderApp('/');
    await waitFor(() => expect(location.pathname).toBe('/resort-demo'));
    await waitFor(() => expect(tile('A-101')).not.toBeNull());
  });
});

describe('S1 · 3D on demand through the SceneController port (NullSceneController)', () => {
  it('loads on request, keeps the same states, announces readiness and drives focus/zoom/next', async () => {
    const user = userEvent.setup();
    window.__r3dAnalytics = [];
    performance.clearMarks();
    const { scene } = renderPage(`/resort-demo?${FAMILY}`, { caps: WEBGL });
    await waitFor(() => expect(tile('A-101')).not.toBeNull());
    await user.click(screen.getByRole('radio', { name: '3D' }));
    await waitFor(() => expect(screen.getByTestId('announcer').textContent).toBe('Vista 3D pronta'));
    expect(scene.calls.find((c) => c.method === 'load')).toEqual({ method: 'load', quality: expect.stringMatching(/low|medium|high/) });
    expect(Object.keys(scene.states)).toHaveLength(120);
    expect(performance.getEntriesByName('r3d:scene-requested')).toHaveLength(1);
    expect(performance.getEntriesByName('r3d:scene-ready')).toHaveLength(1);
    expect(window.__r3dAnalytics!.some((e) => e.name === 'scene_loaded' && e.properties.mode === '3d')).toBe(true);

    await user.click(screen.getByTestId('poi-water-park'));
    await waitFor(() => expect(scene.calls.some((c) => c.method === 'focus' && c.target.kind === 'poi')).toBe(true));
    await user.click(screen.getByRole('button', { name: 'Aproximar' }));
    expect(scene.calls.some((c) => c.method === 'zoom')).toBe(true);
    await user.click(screen.getByRole('button', { name: /Próximo quarto disponível/ }));
    await waitFor(() => expect(new URLSearchParams(location.search).get('room')).toMatch(/^[A-C]-\d+$/));
    const selected = Object.entries(scene.states).find(([, s]) => s === 'selected');
    expect(selected).toBeTruthy();

    // a pick in the 3D view selects the same room in the URL (and in the plan)
    const other = Object.entries(scene.states).find(([, s]) => s === 'available')![0];
    scene.pick(other);
    await waitFor(() => expect(scene.states[other]).toBe('selected'));

    await user.click(screen.getByRole('button', { name: 'Voltar à visão geral' }));
    await waitFor(() => expect(scene.calls.at(-1)).toMatchObject({ method: 'focus', target: { kind: 'home' } }));
  });

  it('a WebGL context loss returns to the plan with the retry banner', async () => {
    const user = userEvent.setup();
    const { scene } = renderPage(`/resort-demo?${FAMILY}&view=3d`, { caps: WEBGL });
    await waitFor(() => expect(screen.getByTestId('announcer').textContent).toBe('Vista 3D pronta'));
    const { SceneLoadError } = await import('@resort3d/scene');
    scene.fail(new SceneLoadError('context-lost'));
    await screen.findByTestId('banner-scene-error');
    expect(new URLSearchParams(location.search).get('view')).toBe('plan');
    await user.click(screen.getByRole('button', { name: 'Tentar o 3D de novo' }));
    expect(new URLSearchParams(location.search).get('view')).toBe('3d');
  });
});
