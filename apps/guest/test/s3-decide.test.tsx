import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import type { AvailabilitySearchResult } from '@resort3d/api-client';
import { renderPage, server, setupMockServer, tile } from './helpers';

setupMockServer();

const COUPLE = 'checkIn=2027-01-10&checkOut=2027-01-14&adults=2';
const C108 = '0406ab18-56d3-5996-9c0b-21c0731f20e6';
const C109 = '0150a7d1-fa3b-5335-a98d-c251af02a533';
const C206 = '2fd4bff3-8824-5f59-9c40-37b44bde1012';
const B106 = '4f85c6b0-9eec-54d2-8156-b87ef4d407f1';
const params = () => new URLSearchParams(location.search);

describe('S3 · decide', () => {
  it('shared link opens the card; summary keeps the handoff disabled; closing drops the room', async () => {
    const user = userEvent.setup();
    renderPage(`/resort-demo?${COUPLE}&room=C-108`);
    const card = await screen.findByRole('dialog', { name: 'Quarto C-108' });
    expect(await within(card).findByText('Distâncias a pé')).toBeTruthy();
    expect(within(card).getByTestId('room-price').textContent).toMatch(/\/noite .* no total/);
    // Placeholder tour: no button, nothing to load.
    expect(within(card).queryByRole('button', { name: 'Ver o tour' })).toBeNull();
    await user.click(within(card).getByRole('button', { name: 'Reservar este quarto' }));
    const summary = await screen.findByRole('dialog', { name: 'Resumo da reserva' });
    expect(within(summary).getByRole('button', { name: 'Continuar no site do resort' }).getAttribute('aria-disabled')).toBe('true');
    expect(summary.textContent).toContain('Em breve');
    await user.click(within(summary).getByRole('button', { name: 'Voltar' }));
    await user.click(within(card).getByRole('button', { name: 'Fechar' }));
    await waitFor(() => expect(params().has('room')).toBe(false));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('list rooms: details, compare up to 3 in the URL and the price difference', async () => {
    const user = userEvent.setup();
    renderPage(`/resort-demo?${COUPLE}&view=list&compare=${C108},${C109},${C206},${B106}`);
    const tray = await screen.findByTestId('compare-tray');
    expect(tray.textContent).toContain('3 de 3 quartos');
    await user.click(within(tray).getByRole('button', { name: 'Tirar o quarto C-206 da comparação' }));
    expect(params().get('compare')).toBe(`${C108},${C109}`);
    await user.click(within(tray).getByRole('button', { name: 'Comparar agora' }));
    const view = await screen.findByRole('dialog', { name: 'Comparar quartos' });
    await waitFor(() => expect(view.textContent).not.toContain('Carregando'));
    expect(view.textContent).toMatch(/Mesmo preço|Menor preço/);
    await user.click(within(view).getByRole('checkbox', { name: 'Só as diferenças' }));
    await user.click(within(view).getByRole('button', { name: 'Tirar o quarto C-109 da comparação' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    await user.click(screen.getAllByRole('button', { name: /^Ver \d+ quartos?$/ })[0]!);
    await user.click(screen.getAllByRole('button', { name: /^Detalhes do quarto/ })[0]!);
    expect(await screen.findByRole('dialog', { name: /^Quarto / })).toBeTruthy();
  });

  it('tour: gallery with a clear way out', async () => {
    const user = userEvent.setup();
    server.use(
      http.get('*/v1/resorts/:slug/rooms/:roomId', () =>
        HttpResponse.json({
          roomId: C108, number: 'C-108', categoryId: 'x', buildingId: 'c', floorLevel: 0, view: 'pool', walkingMinutes: {},
          photos: [{ url: '/a.jpg', alt: 'Cama' }, { url: '/b.jpg', alt: 'Varanda' }],
          tourUrl: 'https://tour.example/c108',
        }),
      ),
    );
    renderPage(`/resort-demo?${COUPLE}&room=C-108`);
    await user.click(await screen.findByRole('button', { name: 'Ver o tour' }));
    const tour = await screen.findByTestId('room-tour');
    expect(document.activeElement?.textContent).toBe('Fechar');
    expect(tour.textContent).toContain('1 de 2');
    await user.keyboard('{ArrowRight}');
    expect(tour.textContent).toContain('2 de 2');
    expect(within(tour).getByRole('link', { name: /360/ }).getAttribute('target')).toBe('_blank');
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByTestId('room-tour')).toBeNull());
    expect(screen.getByTestId('room-card')).toBeTruthy();
  });

  it('the list header does not count a selected room outside the filters (S2-QA-D01)', async () => {
    renderPage(`/resort-demo?${COUPLE}&view=list&room=A-403&roomView=pool`);
    const header = await screen.findByRole('heading', { name: /categoria/ });
    await waitFor(() => {
      const cards = [...document.querySelectorAll('.r3d-card__free')].reduce((n, e) => n + Number(e.textContent!.match(/\d+/)?.[0] ?? 0), 0);
      expect(cards).toBeGreaterThan(0);
      expect(Number(header.textContent!.match(/\d+/)![0])).toBe(cards);
    });
  });

  it('inverted price range blocks "Mostrar" (S2-QA-D02)', async () => {
    const user = userEvent.setup();
    renderPage(`/resort-demo?${COUPLE}`);
    await user.click(await screen.findByRole('button', { name: 'Filtros' }));
    const sheet = await screen.findByRole('dialog', { name: 'Filtros' });
    await user.type(within(sheet).getByLabelText('Mínimo'), '1500');
    await user.type(within(sheet).getByLabelText('Máximo'), '1200');
    const apply = within(sheet).getByTestId('filters-apply');
    expect(apply.getAttribute('aria-disabled')).toBe('true');
    await user.click(apply);
    expect(params().has('priceMin')).toBe(false);
  });
});

describe('S3 · QA defects, cycle 1', () => {
  it('a sold-out room selected or compared has no price in plan, action bar and list (D01)', async () => {
    const user = userEvent.setup();
    renderPage(`/resort-demo?${COUPLE}&room=A-103&floor=a-f1&compare=15de9aaf-a2eb-5acc-92dc-f9eb538ca439,2a084705-7a6d-519e-84e5-7b3655d29e9f`);
    const card = await screen.findByRole('dialog', { name: 'Quarto A-103' });
    await within(card).findAllByText('Esgotado nas datas escolhidas.');
    await user.click(within(card).getByRole('button', { name: 'Fechar' }));
    // Closing drops the selection; both rooms are still compared.
    await waitFor(() => expect(tile('A-104')?.textContent).toContain('Esgotado'));
    expect(tile('A-104')!.textContent).not.toContain('R$');
    await user.click(tile('A-103')!);
    await waitFor(() => expect(tile('A-103')!.getAttribute('data-state')).toBe('selected'));
    expect(tile('A-103')!.textContent).toContain('Esgotado');
    expect(tile('A-103')!.textContent).not.toContain('R$');
    const bar = screen.getByRole('region', { name: 'Ação principal' });
    expect(bar.textContent).toContain('Quarto A-103 · Esgotado');
    expect(bar.textContent).not.toContain('R$');
    await user.click(screen.getByRole('radio', { name: 'Lista' }));
    for (const number of ['A-103', 'A-104']) {
      const row = await screen.findByTestId(`list-room-${number}`);
      expect(row.textContent).toContain('Indisponível');
      expect(row.textContent).not.toContain('R$');
    }
  });

  it('the list shows the view of the room, not of its category (D02)', async () => {
    renderPage(`/resort-demo?${COUPLE}&view=list&room=C-201`);
    expect((await screen.findByTestId('list-room-C-201')).textContent).toContain('Vista mata');
  });

  it('with dates, a pending search never asks to choose them (D04)', async () => {
    server.use(http.post('*/v1/resorts/:slug/availability-search', () => delay('infinite')));
    renderPage(`/resort-demo?${COUPLE}&room=C-108`);
    const card = await screen.findByRole('dialog', { name: 'Quarto C-108' });
    expect(card.textContent).toContain('Buscando preços');
    expect(card.textContent).not.toContain('Escolha as datas');
  });

  it('without dates, tapping a room on the plan opens its card (D05)', async () => {
    const user = userEvent.setup();
    renderPage('/resort-demo');
    await waitFor(() => expect(tile('A-103')).not.toBeNull());
    await user.click(tile('A-103')!);
    const card = await screen.findByRole('dialog', { name: 'Quarto A-103' });
    expect(card.textContent).toContain('Escolha as datas');
  });

  it('a group that does not fit is not called sold out (D06)', async () => {
    const { loadSearches } = await import('../src/mocks/handlers');
    const hit = (await loadSearches()).find((s) => s.slug === 'resort-demo' && s.id === 'couple' && s.scenario === 'ok')!;
    const body = structuredClone(hit.body) as unknown as AvailabilitySearchResult;
    const category = body.rooms.find((r) => r.number === 'A-403')!.categoryId;
    for (const c of body.categories) {
      if (c.categoryId === category) Object.assign(c, { available: false, availableRooms: 0, matchingRooms: 0, offers: [], unavailableReason: 'occupancy-exceeded' });
    }
    for (const r of body.rooms) if (r.categoryId === category) r.available = false;
    server.use(http.post('*/v1/resorts/:slug/availability-search', () => HttpResponse.json(body)));
    renderPage(`/resort-demo?${COUPLE}&room=A-403`);
    const card = await screen.findByRole('dialog', { name: 'Quarto A-403' });
    expect(await within(card).findAllByText('Não acomoda esse grupo')).not.toHaveLength(0);
    expect(card.textContent).not.toContain('Esgotado');
  });

  it('closing the desktop panel returns the focus to the room (D09)', async () => {
    const user = userEvent.setup();
    vi.spyOn(window, 'matchMedia').mockImplementation(
      (query) => ({ matches: query.includes('min-width'), media: query, addEventListener: () => undefined, removeEventListener: () => undefined }) as unknown as MediaQueryList,
    );
    renderPage(`/resort-demo?${COUPLE}&room=C-108`);
    const card = await screen.findByTestId('room-card');
    await waitFor(() => expect(tile('C-108')).not.toBeNull());
    await user.click(within(card).getByRole('button', { name: 'Fechar' }));
    await waitFor(() => expect(document.activeElement).toBe(tile('C-108')));
  });

  it('Esc closes the desktop panel from outside it and focuses the linked room in the list (D17)', async () => {
    const user = userEvent.setup();
    vi.spyOn(window, 'matchMedia').mockImplementation(
      (query) => ({ matches: query.includes('min-width'), media: query, addEventListener: () => undefined, removeEventListener: () => undefined }) as unknown as MediaQueryList,
    );
    renderPage(`/resort-demo?${COUPLE}&view=list&room=C-108`);
    await screen.findByTestId('room-card');
    // The language menu keeps its own Esc.
    await user.click(screen.getByRole('button', { name: /Idioma/ }));
    await user.keyboard('{Escape}');
    expect(screen.getByTestId('room-card')).toBeTruthy();
    expect(screen.queryByRole('menu')).toBeNull();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(params().has('room')).toBe(false));
    await waitFor(() => expect(document.activeElement?.getAttribute('aria-label')).toBe('Detalhes do quarto C-108'));
  });
});
