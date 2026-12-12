import { type Page, expect, test } from '@playwright/test';
import { DS01, resortUrl } from '../fixtures/scenarios';
import { ROOMS } from '../fixtures/decide';

/**
 * S4 · foco por teclado (LIÇÃO do S3: medir Tab e Shift+Tab com matriz de larguras e alturas de janela).
 * Para cada parada de foco mede, com 15 pontos por controle, se o controle aparece (não está coberto por barra,
 * bandeja, rodapé nem fora da janela). "Coberto" = nenhum ponto visível (WCAG 2.2, 2.4.11).
 * "Cortado" = menos de 100% do controle dentro da janela depois do foco (referência: D19 do C2 v1.3.0).
 *
 * Matriz padrão (rápida): larguras 360, 390, 1024, 1440 e alturas 600, 800, 1000.
 * Completa: S4_FOCUS_FULL=1 → larguras 360, 390, 768, 1024, 1280, 1440 e alturas de 600 a 1100 de 50 em 50.
 * Só o projeto desktop-chrome roda (o viewport vem da matriz).
 */
const FULL = process.env.S4_FOCUS_FULL === '1';
const WIDTHS = FULL ? [360, 390, 768, 1024, 1280, 1440] : [360, 390, 1024, 1440];
const HEIGHTS = FULL ? [600, 650, 700, 750, 800, 850, 900, 950, 1000, 1050, 1100] : [600, 800, 1000];
const CHECKOUT = 'https://checkout.fake-engine.invalid/**';
const ROOM = { room: 'A-403', view: 'plan', floor: 'a-f4' };

interface Stop {
  name: string;
  covered: boolean;
  /** fração da área do controle que está dentro da janela (0–1) */
  inView: number;
  /** pontos visíveis em 15 amostras */
  visible: number;
}

/** Percorre com a tecla e devolve os controles que receberam o foco sem aparecer por completo. */
async function walk(page: Page, key: 'Tab' | 'Shift+Tab', presses: number, scope?: string): Promise<string[]> {
  const problems: string[] = [];
  for (let i = 0; i < presses; i++) {
    await page.keyboard.press(key);
    const stop = await page.evaluate((sel): Stop | null => {
      const el = document.activeElement as HTMLElement | null;
      if (!el || el === document.body) return null;
      if (sel && !el.closest(sel)) return null;
      const b = el.getBoundingClientRect();
      if (b.width === 0 || b.height === 0) return null;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const w = Math.max(0, Math.min(b.right, vw) - Math.max(b.left, 0));
      const h = Math.max(0, Math.min(b.bottom, vh) - Math.max(b.top, 0));
      const inView = (w * h) / (b.width * b.height);
      let visible = 0;
      for (let ix = 0; ix < 5; ix++) {
        for (let iy = 0; iy < 3; iy++) {
          const x = b.left + 1 + ((b.width - 2) * ix) / 4;
          const y = b.top + 1 + ((b.height - 2) * iy) / 2;
          if (x < 0 || y < 0 || x >= vw || y >= vh) continue;
          const hit = document.elementFromPoint(x, y);
          if (hit && (el.contains(hit) || hit.contains(el) && hit === el)) visible++;
        }
      }
      const name = (el.getAttribute('aria-label') ?? el.textContent ?? el.tagName).replace(/\s+/g, ' ').trim().slice(0, 40);
      return { name, covered: visible === 0, inView, visible };
    }, scope);
    if (!stop) continue;
    if (stop.covered) problems.push(`${key}: "${stop.name}" coberto`);
    else if (stop.inView < 0.99) problems.push(`${key}: "${stop.name}" cortado (${Math.round(stop.inView * 100)}% na janela)`);
  }
  return problems;
}

/** Um ciclo completo dentro de um diálogo com foco preso (Tab e Shift+Tab). */
async function walkDialog(page: Page, testId: string) {
  const scope = `[data-testid="${testId}"]`;
  await expect(page.locator(scope)).toBeVisible();
  return [...(await walk(page, 'Tab', 10, scope)), ...(await walk(page, 'Shift+Tab', 10, scope))];
}

async function seedMarker(page: Page, expiresInMs: number) {
  await page.addInitScript((ms) => {
    sessionStorage.setItem('r3d:handoff', JSON.stringify({ slug: 'resort-demo', expiresAt: new Date(Date.now() + ms).toISOString(), board: null }));
  }, expiresInMs);
}

test.beforeEach(async ({ page, context }, info) => {
  test.skip(info.project.name !== 'desktop-chrome', 'a matriz define o viewport; roda só em um projeto');
  await context.route(CHECKOUT, (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<title>checkout</title>' }));
  void page;
});

for (const width of WIDTHS) {
  for (const height of HEIGHTS) {
    test.describe(`foco ${width}x${height}`, () => {
      test.beforeEach(async ({ page }) => {
        await page.setViewportSize({ width, height });
      });

      const openCard = async (page: Page, extra: Record<string, string> = {}) => {
        await page.goto(resortUrl(DS01, { ...ROOM, ...extra }));
        await expect(page.getByTestId('room-card').locator('.r3d-room__facts')).toBeVisible();
      };
      const openSummary = async (page: Page, extra: Record<string, string> = {}) => {
        await openCard(page, extra);
        await page.getByTestId('room-card').getByRole('button', { name: 'Reservar este quarto' }).click();
        await expect(page.getByTestId('booking-summary')).toBeVisible();
      };

      test('resumo (padrão) e erro do motor', async ({ page }) => {
        await page.addInitScript(() => {
          const real = window.fetch.bind(window);
          window.fetch = async (input, init) => {
            const url = input instanceof Request ? input.url : String(input);
            if (/\/handoff$/.test(url)) return new Response(JSON.stringify({ type: 'urn:resort3d:problem:booking-engine-unavailable', title: 'x', status: 503 }), { status: 503, headers: { 'content-type': 'application/problem+json' } });
            return real(input, init);
          };
        });
        await openSummary(page);
        const problems = await walkDialog(page, 'booking-summary');
        await page.getByTestId('booking-summary').getByRole('button', { name: 'Continuar no site do resort' }).click();
        await expect(page.getByTestId('booking-summary').getByRole('alert')).toBeVisible();
        problems.push(...(await walkDialog(page, 'booking-summary')));
        expect(problems).toEqual([]);
      });

      test('resumo expirado na volta e card com o aviso de retorno', async ({ page }) => {
        await seedMarker(page, -60_000);
        await openCard(page);
        await expect(page.getByTestId('summary-expired')).toBeVisible();
        const problems = await walkDialog(page, 'booking-summary');
        await page.keyboard.press('Escape');
        await expect(page.getByTestId('booking-summary')).toHaveCount(0);
        // O foco deve estar no título do card depois de fechar o resumo (teste D03 abaixo); aqui parte-se dele.
        await page.getByTestId('room-card').getByRole('heading').first().focus();
        problems.push(...(await walk(page, 'Tab', 45)), ...(await walk(page, 'Shift+Tab', 45)));
        expect(problems).toEqual([]);
      });

      test('compartilhar (com quarto e sem quarto)', async ({ page }) => {
        await openCard(page);
        const desktop = width >= 1024;
        const trigger = desktop ? page.getByRole('banner').getByRole('button', { name: 'Compartilhar' }) : page.getByTestId('room-card').getByRole('button', { name: 'Compartilhar' });
        await trigger.click();
        const problems = await walkDialog(page, 'share-sheet');
        await page.keyboard.press('Escape');
        await expect(page.getByTestId('share-sheet')).toHaveCount(0);
        // Sem quarto aberto: o botão do cabeçalho.
        await page.goto(resortUrl(DS01, { view: 'plan' }));
        await page.getByRole('banner').getByRole('button', { name: 'Compartilhar' }).click();
        problems.push(...(await walkDialog(page, 'share-sheet')));
        expect(problems).toEqual([]);
      });
    });
  }
}

// D19 (C2 v1.3.0): o chip de lugar focado fica 100% à mostra na fileira.
for (const width of FULL ? [360, 390, 430] : [390]) {
  test(`D19 chip de lugar focado inteiro ${width}px`, async ({ page }) => {
    test.fail(true, "S3-QA-D19 ainda aberto: o chip focado não rola para ficar inteiro (C2 v1.3.0). Remover esta marca quando corrigir.");
    await page.setViewportSize({ width, height: 844 });
    await page.goto(resortUrl(DS01, { view: 'plan' }));
    const nav = page.locator('nav.r3d-chips').first();
    await expect(nav).toBeVisible();
    const cut: string[] = [];
    await nav.getByRole('button').first().focus();
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press('Tab');
      const info = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement;
        const chips = el.closest('nav');
        if (!chips) return null;
        const b = el.getBoundingClientRect();
        const n = chips.getBoundingClientRect();
        const w = Math.max(0, Math.min(b.right, n.right, innerWidth) - Math.max(b.left, n.left, 0));
        return { name: el.textContent?.trim() ?? '', share: w / b.width };
      });
      if (info && info.share < 0.99) cut.push(`${info.name}: ${Math.round(info.share * 100)}% à mostra`);
    }
    expect(cut, 'chip cortado ao receber o foco').toEqual([]);
  });
}

// D20 (C2 v1.3.0): a bandeja não cobre "Próximo quarto disponível" no 3D (1024 × 768 e 1280 × 720).
for (const [width, height] of [[1024, 768], [1280, 720]] as const) {
  test(`D20 bandeja não cobre os controles do 3D ${width}x${height}`, async ({ page }) => {
    test.fail(width === 1024, "S3-QA-D20 aberto a 1024: a bandeja ainda quebra em 2 linhas (C2 v1.3.0). Remover quando corrigir.");
    await page.setViewportSize({ width, height });
    await page.goto(resortUrl(DS01, { view: '3d', compare: [ROOMS['A-403'], ROOMS['A-408'], ROOMS['C-303']].join(',') }));
    const next = page.getByRole('button', { name: 'Próximo quarto disponível →' });
    await expect(next).toBeVisible({ timeout: 30_000 });
    await next.scrollIntoViewIfNeeded();
    const covered = await next.evaluate((el) => {
      const b = el.getBoundingClientRect();
      const hit = [0.1, 0.5, 0.9].flatMap((fx) => [0.2, 0.8].map((fy) => document.elementFromPoint(b.left + b.width * fx, b.top + b.height * fy)));
      return hit.filter((h) => !(h && el.contains(h))).length;
    });
    expect(covered, 'pontos do botão cobertos').toBe(0);
    const rows = await page.locator('.r3d-tray li').count();
    expect(rows).toBeGreaterThan(0);
    const trayHeight = await page.locator('.r3d-tray').evaluate((el) => el.getBoundingClientRect().height);
    expect(trayHeight, 'bandeja em uma linha').toBeLessThan(80);
  });
}

// Quebra proposital: a medição precisa acusar uma barra fixa sobre o resumo (prova de que o teste falha de verdade).
test('medição detecta controle coberto (quebra proposital)', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 600 });
  await page.goto(resortUrl(DS01, { ...ROOM }));
  await expect(page.getByTestId('room-card').locator('.r3d-room__facts')).toBeVisible();
  await page.getByTestId('room-card').getByRole('button', { name: 'Reservar este quarto' }).click();
  await expect(page.getByTestId('booking-summary')).toBeVisible();
  await page.addStyleTag({ content: 'body::after{content:"";position:fixed;left:0;right:0;bottom:0;height:200px;background:#000;z-index:99999;pointer-events:auto}' });
  const problems = await walkDialog(page, 'booking-summary');
  expect(problems.length).toBeGreaterThan(0);
});

// S4-QA-D03: com o resumo reaberto pela volta (link vencido), ao fechar o foco deve ir ao card; no compose ele cai no <body>.
test('após fechar o resumo reaberto na volta o foco fica no card', async ({ page }) => {
  test.fail(!!process.env.E2E_BASE_URL, 'S4-QA-D03: no compose o foco cai no body (corrida entre o foco do card e a abertura do resumo)');
  await page.setViewportSize({ width: 390, height: 800 });
  await seedMarker(page, -60_000);
  await page.goto(resortUrl(DS01, { ...ROOM }));
  await expect(page.getByTestId('summary-expired')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('booking-summary')).toHaveCount(0);
  expect(await page.evaluate(() => !!document.activeElement?.closest('[data-testid="room-card"]'))).toBe(true);
});
