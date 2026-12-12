import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AnalyticsEvent } from '../src/app/analytics';
import { renderPage, server, setupMockServer } from './helpers';

setupMockServer();

const COUPLE = 'checkIn=2027-01-10&checkOut=2027-01-14&adults=2';
const events = (name: string) => (window.__r3dAnalytics ?? []).filter((e: AnalyticsEvent) => e.name === name);
const desktop = () =>
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (query: string) => ({ matches: query === '(min-width: 1024px)', media: query, addEventListener: () => undefined, removeEventListener: () => undefined }) as unknown as MediaQueryList,
  );

async function openSummary(user: ReturnType<typeof userEvent.setup>, url = `/resort-demo?${COUPLE}&room=C-108`) {
  renderPage(url);
  const card = await screen.findByTestId('room-card');
  await within(card).findByText('Distâncias a pé');
  await user.click(within(card).getByRole('button', { name: 'Reservar este quarto' }));
  return screen.findByRole('dialog', { name: 'Resumo da reserva' });
}
const problem = (status: number, code: string) =>
  HttpResponse.json({ type: `urn:resort3d:problem:${code}`, title: code, status }, { status, headers: { 'Content-Type': 'application/problem+json' } });

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  sessionStorage.clear();
  window.__r3dAnalytics = [];
});

describe('S4 · handoff', () => {
  it('opens the recorded checkout link, tracks handoff_started without personal data and leaves a mark for the return', async () => {
    desktop();
    const open = vi.spyOn(window, 'open').mockReturnValue({} as Window);
    const user = userEvent.setup();
    const summary = await openSummary(user);
    await user.click(within(summary).getByRole('button', { name: 'Continuar no site do resort' }));
    await waitFor(() => expect(open).toHaveBeenCalledTimes(1));
    expect(open.mock.calls[0]![0]).toMatch(/^https:\/\/checkout\.fake-engine\.invalid\/resort-demo\/checkout\?/);
    const manual = await within(summary).findByTestId('summary-open');
    expect(manual.getAttribute('rel')).toBe('noopener noreferrer');
    expect(manual.getAttribute('href')).toBe(open.mock.calls[0]![0]);
    expect(summary.textContent).toContain('Abrindo o site do resort…');
    const [event] = events('handoff_started');
    expect(Object.keys(event!.properties).filter((k) => !['adults', 'boardType', 'categoryId', 'children', 'nights', 'roomId', 'totalAmount'].includes(k))).toEqual([]);
    expect(event!.properties).toMatchObject({ nights: 4, adults: 2, children: 0 });
    expect(JSON.parse(sessionStorage.getItem('r3d:handoff')!)).toMatchObject({ slug: 'resort-demo' });
  });

  it('generating, then slow after 4 s; Voltar cancels and ignores the answer', async () => {
    server.use(http.post('*/v1/resorts/:slug/handoff', async () => { await delay(200); return HttpResponse.json({ checkoutUrl: 'https://x.invalid/c', expiresAt: new Date(Date.now() + 60_000).toISOString() }, { status: 201 }); }));
    const open = vi.spyOn(window, 'open').mockReturnValue({} as Window);
    desktop();
    const user = userEvent.setup();
    const summary = await openSummary(user);
    await user.click(within(summary).getByRole('button', { name: 'Continuar no site do resort' }));
    const busy = within(summary).getByRole('button', { name: 'Gerando o link…' });
    expect(busy.getAttribute('aria-disabled')).toBe('true');
    await user.click(within(summary).getByRole('button', { name: 'Voltar' }));
    await delay(300);
    expect(open).not.toHaveBeenCalled();
    expect(sessionStorage.getItem('r3d:handoff')).toBeNull();
  });

  it('slow message appears when the answer takes more than 4 s', async () => {
    server.use(http.post('*/v1/resorts/:slug/handoff', () => new Promise(() => undefined)));
    const user = userEvent.setup();
    const summary = await openSummary(user);
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await user.click(within(summary).getByRole('button', { name: 'Continuar no site do resort' }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(4100);
    });
    expect(within(summary).getByTestId('summary-status').textContent).toContain('Está demorando mais que o normal');
  });

  it.each([
    [409, 'selection-unavailable', 'Esta opção não está mais disponível', 'Ver outros quartos'],
    [503, 'booking-engine-unavailable', 'Não conseguimos abrir o site do resort agora', 'Tentar de novo'],
    [504, 'booking-engine-timeout', 'Não conseguimos abrir o site do resort agora', 'Tentar de novo'],
    [400, 'validation-error', 'Algo na seleção não bate com a busca', 'Voltar'],
  ])('%i %s shows the matching state', async (status, code, title, action) => {
    server.use(http.post('*/v1/resorts/:slug/handoff', () => problem(status, code)));
    const user = userEvent.setup();
    const summary = await openSummary(user);
    await user.click(within(summary).getByRole('button', { name: 'Continuar no site do resort' }));
    const alert = await within(summary).findByRole('alert');
    expect(alert.textContent).toContain(title);
    expect(within(summary).getByRole('button', { name: action })).toBeTruthy();
    if (status !== 409 && status !== 400) expect(alert.textContent).toContain(code);
  });

  it('demo without a recording says so (mock-not-recorded), with a retry', async () => {
    server.use(http.post('*/v1/resorts/:slug/handoff', () => HttpResponse.json({ type: 'urn:resort3d:problem:mock-not-recorded', title: 't', status: 503, detail: 'O modo demonstração só tem links gravados.' }, { status: 503, headers: { 'Content-Type': 'application/problem+json' } })));
    const user = userEvent.setup();
    const summary = await openSummary(user);
    await user.click(within(summary).getByRole('button', { name: 'Continuar no site do resort' }));
    expect((await within(summary).findByRole('alert')).textContent).toContain('O modo demonstração só tem links gravados.');
    expect(within(summary).getByRole('button', { name: 'Tentar de novo' })).toBeTruthy();
  });

  it('opening an expired link again asks for a new one', async () => {
    desktop();
    vi.spyOn(window, 'open').mockReturnValue({} as Window);
    server.use(http.post('*/v1/resorts/:slug/handoff', () => HttpResponse.json({ checkoutUrl: 'https://x.invalid/c', expiresAt: new Date(Date.now() + 1500).toISOString() }, { status: 201 })));
    const user = userEvent.setup();
    const summary = await openSummary(user);
    await user.click(within(summary).getByRole('button', { name: 'Continuar no site do resort' }));
    const manual = await within(summary).findByTestId('summary-open');
    await delay(1600);
    await user.click(manual);
    expect(within(summary).getByTestId('summary-expired').textContent).toContain('O link expirou');
    expect(within(summary).getByRole('button', { name: 'Gerar novo link' })).toBeTruthy();
  });

  it('refuses a checkout link that is not http(s)', async () => {
    server.use(http.post('*/v1/resorts/:slug/handoff', () => HttpResponse.json({ checkoutUrl: 'javascript:alert(1)', expiresAt: new Date(Date.now() + 60_000).toISOString() }, { status: 201 })));
    const user = userEvent.setup();
    const summary = await openSummary(user);
    await user.click(within(summary).getByRole('button', { name: 'Continuar no site do resort' }));
    expect((await within(summary).findByRole('alert')).textContent).toContain('Não conseguimos abrir o site do resort agora');
  });
});

describe('S4 · volta do checkout', () => {
  it('a mark from this session shows the banner over the restored room; refresh and dismiss', async () => {
    sessionStorage.setItem('r3d:handoff', JSON.stringify({ slug: 'resort-demo', expiresAt: new Date(Date.now() + 600_000).toISOString(), board: null }));
    const user = userEvent.setup();
    renderPage(`/resort-demo?${COUPLE}&room=C-108`);
    const banner = await screen.findByTestId('return-banner');
    expect(banner.textContent).toContain('Mantivemos sua busca e o quarto que você escolheu.');
    await screen.findByRole('dialog', { name: 'Quarto C-108' });
    await user.click(within(banner).getByRole('button', { name: 'Fechar aviso' }));
    expect(screen.queryByTestId('return-banner')).toBeNull();
    expect(sessionStorage.getItem('r3d:handoff')).toBeNull();
  });

  it('without a mark there is no banner; with an expired link the summary reopens as expired', async () => {
    renderPage(`/resort-demo?${COUPLE}&room=C-108`);
    await screen.findByRole('dialog', { name: 'Quarto C-108' });
    expect(screen.queryByTestId('return-banner')).toBeNull();
  });

  it('expired mark reopens the summary in the expired state', async () => {
    sessionStorage.setItem('r3d:handoff', JSON.stringify({ slug: 'resort-demo', expiresAt: new Date(Date.now() - 1000).toISOString(), board: null }));
    renderPage(`/resort-demo?${COUPLE}&room=C-108`);
    const summary = await screen.findByRole('dialog', { name: 'Resumo da reserva' });
    expect(within(summary).getByTestId('summary-expired').textContent).toContain('O link expirou');
    expect(screen.getByTestId('return-banner')).toBeTruthy();
  });
});

describe('S4 · compartilhar', () => {
  it('shows the link of the room, WhatsApp wa.me with name and URL, copy, and C9 events without PII', async () => {
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue(undefined);
    renderPage(`/resort-demo?${COUPLE}&childrenAges=4&room=C-108&view=plan`);
    const card = await screen.findByRole('dialog', { name: 'Quarto C-108' });
    // On phones the header is behind the sheet: the card has its own button.
    await user.click(within(card).getByRole('button', { name: 'Compartilhar' }));
    const sheet = await screen.findByRole('dialog', { name: 'Compartilhar' });
    expect(sheet.textContent).toContain('Link do quarto C-108');
    const url = (within(sheet).getByTestId('share-url') as HTMLInputElement).value;
    const parsed = new URL(url);
    expect(parsed.pathname).toBe('/resort-demo');
    expect(Object.fromEntries(parsed.searchParams)).toEqual({ checkIn: '2027-01-10', checkOut: '2027-01-14', adults: '2', childrenAges: '4', room: 'C-108', lang: 'pt-BR' });
    const wa = within(sheet).getByRole('link', { name: 'Enviar pelo WhatsApp' });
    const href = new URL(wa.getAttribute('href')!);
    expect(href.origin + href.pathname).toBe('https://wa.me/');
    expect(href.searchParams.get('text')).toMatch(/^Olha este quarto no .+: http/);
    expect(href.searchParams.get('text')!.endsWith(url)).toBe(true);
    expect(wa.getAttribute('target')).toBe('_blank');
    expect(wa.getAttribute('rel')).toBe('noopener noreferrer');
    expect(within(sheet).getByText('Os preços podem mudar; confirme no site do resort.')).toBeTruthy();
    await user.click(within(sheet).getByRole('button', { name: 'Copiar link' }));
    await waitFor(() => expect(within(sheet).getByRole('button', { name: /Link copiado/ })).toBeTruthy());
    expect(writeText).toHaveBeenCalledWith(url);
    await user.click(wa);
    expect(events('share_link_created').map((e) => e.properties)).toEqual([{ channel: 'copy' }, { channel: 'whatsapp' }]);
  });

  it('copy failure keeps the link selected and says so; search scope without room', async () => {
    const user = userEvent.setup();
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('denied'));
    renderPage(`/resort-demo?${COUPLE}&view=plan`);
    await user.click(await screen.findByRole('button', { name: 'Compartilhar' }));
    const sheet = await screen.findByRole('dialog', { name: 'Compartilhar' });
    expect(sheet.textContent).toContain('Link da busca (datas e filtros)');
    expect(new URL((within(sheet).getByTestId('share-url') as HTMLInputElement).value).searchParams.has('room')).toBe(false);
    await user.click(within(sheet).getByRole('button', { name: 'Copiar link' }));
    await waitFor(() => expect(sheet.textContent).toContain('Não deu para copiar.'));
    expect(document.activeElement).toBe(within(sheet).getByTestId('share-url'));
  });
});
