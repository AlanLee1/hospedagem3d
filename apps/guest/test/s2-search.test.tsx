import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { renderPage, server, setupMockServer, tile } from './helpers';

setupMockServer();

const COUPLE = 'checkIn=2027-01-10&checkOut=2027-01-14&adults=2';
const params = () => new URLSearchParams(location.search);
const states = () => [...document.querySelectorAll('[data-testid^="room-C-1"]')].map((g) => g.getAttribute('data-state'));

describe('S2 · search and filters', () => {
  it('filters from a link dim the other rooms, show chips and can be removed', async () => {
    const user = userEvent.setup();
    renderPage(`/resort-demo?${COUPLE}&accessible=1&floors=0&building=c`);
    await waitFor(() => expect(states()).toContain('dimmed'));
    const chips = screen.getByTestId('active-filters');
    expect(within(chips).getByRole('button', { name: /Quarto acessível/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Filtros, 2 ativos' })).toBeTruthy();
    await user.click(within(chips).getByRole('button', { name: 'Limpar filtros' }));
    await waitFor(() => expect(states()).not.toContain('dimmed'));
    expect(params().has('accessible')).toBe(false);
  });

  it('sheet: the draft shows the live count and only "Mostrar" writes the URL', async () => {
    const user = userEvent.setup();
    window.__r3dAnalytics = [];
    renderPage(`/resort-demo?${COUPLE}&building=c`);
    await user.click(await screen.findByRole('button', { name: 'Filtros' }));
    const sheet = await screen.findByRole('dialog', { name: 'Filtros' });
    await user.click(within(sheet).getByRole('button', { name: 'Vista piscina' }));
    expect(params().has('roomView')).toBe(false);
    const apply = await within(sheet).findByRole('button', { name: /^Mostrar \d+ quartos$/ }, { timeout: 3000 });
    await user.click(apply);
    expect(params().get('roomView')).toBe('pool');
    expect(screen.queryByRole('dialog')).toBeNull();
    await waitFor(() => expect(states()).toContain('dimmed'));
    expect(window.__r3dAnalytics!.some((e) => e.name === 'filter_changed' && e.properties.filter === 'view')).toBe(true);
  });

  it('empty by filters: banner with "clear"', async () => {
    renderPage(`/resort-demo?${COUPLE}&roomView=lake&accessible=1`);
    expect((await screen.findByTestId('banner-no-match')).textContent).toContain('Nenhum quarto com esses filtros');
  });

  it('unrecorded combination in the demo: said plainly, plan stays usable', async () => {
    renderPage(`/resort-demo?${COUPLE}&roomView=forest`);
    expect((await screen.findByTestId('banner-not-recorded')).textContent).toContain('Demonstração');
    await waitFor(() => expect(tile('A-101')).not.toBeNull());
  });

  it('form: validates each child age, then writes the stay to the URL and closes', async () => {
    const user = userEvent.setup();
    renderPage('/resort-demo');
    await user.click(await screen.findByRole('button', { name: 'Escolher datas' }));
    const form = await screen.findByRole('dialog', { name: 'Quando e quem vem?' });
    await user.type(within(form).getByLabelText('Entrada'), '2027-01-10');
    await user.type(within(form).getByLabelText('Saída'), '2027-01-14');
    expect(form.textContent).toContain('4 noites');
    await user.click(within(form).getByRole('button', { name: 'Adicionar: Crianças' }));
    await user.click(within(form).getByRole('button', { name: 'Ver preços' }));
    expect(form.textContent).toContain('Informe a idade de cada criança.');
    expect(params().has('checkIn')).toBe(false);
    await user.click(within(form).getByRole('button', { name: 'Remover: Crianças' }));
    await user.click(within(form).getByRole('button', { name: 'Ver preços' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(params().get('checkIn')).toBe('2027-01-10');
    expect(params().get('adults')).toBe('2');
    expect(screen.getByRole('button', { name: 'Alterar' })).toBeTruthy();
  });

  it('stale quote: warning with the quote date and price may change', async () => {
    const { loadSearches } = await import('../src/mocks/handlers');
    const hit = (await loadSearches()).find((s) => s.slug === 'resort-demo' && s.id === 'couple' && s.scenario === 'stale')!;
    server.use(http.post('*/v1/resorts/:slug/availability-search', () => HttpResponse.json(hit.body)));
    renderPage(`/resort-demo?${COUPLE}&room=A-403`);
    expect((await screen.findByTestId('banner-stale')).textContent).toMatch(/Preços de \d{2}\/\d{2}/);
    expect(screen.getByRole('region', { name: 'Ação principal' }).textContent).toContain('pode ter mudado');
  });

  it('service unavailable has its own state', async () => {
    server.use(
      http.post('*/v1/resorts/:slug/availability-search', () =>
        HttpResponse.json({ type: 'urn:resort3d:problem:service-unavailable', title: 'x', status: 503 }, { status: 503 }),
      ),
    );
    renderPage(`/resort-demo?${COUPLE}`);
    expect((await screen.findByTestId('state-service-error')).textContent).toContain('fora do ar');
  });
});
