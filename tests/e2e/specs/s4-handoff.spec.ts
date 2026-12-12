import { type Page, expect, test } from '@playwright/test';
import { DS01, resortUrl } from '../fixtures/scenarios';
import { seriousAxeViolations } from '../fixtures/app';
import { captureApi } from '../fixtures/decide';

/** Fatia S4 (S4-FE): handoff ao checkout, volta restaurando pela URL e compartilhar. O checkout do motor é interceptado. */
const isLg = (page: Page) => (page.viewportSize()?.width ?? 0) >= 1024;
const CHECKOUT = 'https://checkout.fake-engine.invalid/**';
const roomUrl = (extra: Record<string, string> = {}) => resortUrl(DS01, { view: 'plan', room: 'A-403', floor: 'a-f4', ...extra });
const summary = (page: Page) => page.getByTestId('booking-summary');
const events = (page: Page, name: string) =>
  page.evaluate((n) => ((window as unknown as { __r3dAnalytics?: { name: string; properties: Record<string, unknown> }[] }).__r3dAnalytics ?? []).filter((e) => e.name === n), name);

test.beforeEach(async ({ page }, info) => {
  await captureApi(page);
  await page.context().route(CHECKOUT, (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<title>checkout</title>' }));
  if (!info.project.name.startsWith('desktop')) await page.setViewportSize({ width: 390, height: 844 });
});

async function openSummary(page: Page, extra: Record<string, string> = {}) {
  await page.goto(roomUrl(extra));
  const card = page.getByTestId('room-card');
  await expect(card.locator('.r3d-room__facts')).toBeVisible();
  await card.getByRole('button', { name: 'Reservar este quarto' }).click();
  await expect(summary(page)).toBeVisible();
}
const go = (page: Page) => summary(page).getByRole('button', { name: 'Continuar no site do resort' });

test.describe('S4 · handoff', () => {
  test('abre o checkout do motor e volta com busca e quarto restaurados pela URL', async ({ page }) => {
    await openSummary(page);
    const before = new URL(page.url());
    if (isLg(page)) {
      const popup = page.waitForEvent('popup');
      await go(page).click();
      expect((await popup).url()).toMatch(/^https:\/\/checkout\.fake-engine\.invalid\//);
      await expect(summary(page).getByTestId('summary-open')).toHaveAttribute('rel', 'noopener noreferrer');
      await expect(summary(page)).toContainText('Abrindo o site do resort…');
    } else {
      await go(page).click({ noWaitAfter: true });
      await page.waitForURL(/checkout\.fake-engine\.invalid/);
      await page.goBack();
      await expect(page).toHaveURL((u) => u.search === before.search);
      await expect(page.getByTestId('return-banner')).toContainText('Mantivemos sua busca e o quarto que você escolheu.');
      await expect(page.getByTestId('room-card')).toBeVisible();
      await page.getByTestId('return-banner').getByRole('button', { name: 'Fechar aviso' }).click();
      await expect(page.getByTestId('return-banner')).toHaveCount(0);
    }
    // No celular a página recarrega na volta e a fila em memória do C9 recomeça; o evento só se vê no desktop.
    if (isLg(page)) {
      const [started] = await events(page, 'handoff_started');
      expect(started!.properties).toMatchObject({ nights: 4, adults: 2, children: 0 });
      expect(Object.keys(started!.properties).filter((k) => !['categoryId', 'roomId', 'boardType', 'nights', 'adults', 'children', 'totalAmount'].includes(k))).toEqual([]);
    }
  });

  // Cenários gravados do motor falso só existem no build com mock (`?mockHandoff=` afeta só o link de checkout).
  for (const [scenario, title, action] of [
    ['sold-out', 'Esta opção não está mais disponível', 'Ver outros quartos'],
    ['down', 'Não conseguimos abrir o site do resort agora', 'Tentar de novo'],
  ] as const) {
    test(`cenário ${scenario} do motor`, async ({ page }) => {
      test.skip(!!process.env.E2E_BASE_URL, 'mockHandoff só existe no build com mock');
      await openSummary(page, { mockHandoff: scenario });
      await go(page).click();
      await expect(summary(page).getByRole('alert')).toContainText(title);
      await expect(summary(page).getByRole('button', { name: action })).toBeVisible();
      expect(await seriousAxeViolations(page), scenario).toEqual([]);
      if (scenario === 'sold-out') {
        await summary(page).getByRole('button', { name: action }).click();
        await expect(summary(page)).toHaveCount(0);
      }
    });
  }
});

test.describe('S4 · compartilhar', () => {
  test('folha com o link do quarto, WhatsApp e copiar; eventos C9 sem dado pessoal', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => undefined);
    await page.goto(roomUrl());
    await expect(page.getByTestId('room-card').locator('.r3d-room__facts')).toBeVisible();
    await (isLg(page) ? page.getByRole('banner').getByRole('button', { name: 'Compartilhar' }) : page.getByTestId('room-card').getByRole('button', { name: 'Compartilhar' })).click();
    const sheet = page.getByTestId('share-sheet');
    await expect(sheet).toContainText('Link do quarto A-403');
    const link = await sheet.getByTestId('share-url').inputValue();
    const url = new URL(link);
    expect(url.searchParams.get('room')).toBe('A-403');
    expect(url.searchParams.get('checkIn')).toBe(DS01.checkIn);
    expect(url.searchParams.has('floor') || url.searchParams.has('view')).toBe(false);
    const wa = sheet.getByRole('link', { name: 'Enviar pelo WhatsApp' });
    const href = new URL((await wa.getAttribute('href'))!);
    expect(`${href.origin}${href.pathname}`).toBe('https://wa.me/');
    expect(href.searchParams.get('text')!.endsWith(link)).toBe(true);
    expect(await seriousAxeViolations(page), 'compartilhar').toEqual([]);
    await sheet.getByRole('button', { name: 'Copiar link' }).click();
    await expect(sheet.getByRole('button', { name: /Link copiado/ })).toBeVisible();
    expect((await events(page, 'share_link_created')).map((e) => e.properties)).toEqual([{ channel: 'copy' }]);
    await page.keyboard.press('Escape');
    await expect(sheet).toHaveCount(0);
  });
});
