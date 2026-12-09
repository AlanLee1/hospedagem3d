import { type Page, expect, test } from '@playwright/test';
import { DS01, FREE_ROOM, SLUG, resortUrl } from '../fixtures/scenarios';
import { MARKS, expectPlanInteractive, hasMark, seriousAxeViolations, waitForMark } from '../fixtures/app';

/** Fatia S1 (S1-QA): planta primeiro, 3D sob demanda, navegação guiada, tema, sem WebGL e isolamento. */
const isNoWebgl = (name: string) => name.startsWith('sem-webgl');
const views = (page: Page) => page.getByRole('radiogroup', { name: 'Como ver o resort' });
const places = (page: Page) => page.getByRole('navigation', { name: 'Ir para' });
const param = (page: Page, k: string) => new URL(page.url()).searchParams.get(k);
const compose = !!process.env.E2E_BASE_URL;

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  return errors;
}

test.describe('S1 · explorar o resort', () => {
  test('planta primeiro: o motor 3D e o modelo só são baixados a pedido', async ({ page }, info) => {
    const heavy: string[] = [];
    page.on('request', (r) => {
      if (/\/three-[\w-]+\.js|\.glb(\?|$)/.test(r.url())) heavy.push(r.url());
    });
    await page.goto(resortUrl(DS01, { view: 'plan' }));
    await expectPlanInteractive(page);
    await page.waitForLoadState('networkidle');
    expect(heavy, 'nada de 3D antes do pedido').toEqual([]);
    expect(await hasMark(page, MARKS.sceneRequested)).toBe(false);
    if (isNoWebgl(info.project.name)) return;
    await views(page).getByRole('radio', { name: /3D/ }).click();
    await waitForMark(page, MARKS.sceneReady, 30_000);
    expect(heavy.some((u) => u.endsWith('.glb'))).toBe(true);
  });

  test('POIs e blocos na planta: seleção na URL, rodapé de distância, volta à visão geral e recarga', async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto(resortUrl(DS01, { view: 'plan' }));
    await expectPlanInteractive(page);
    await expect(places(page).getByRole('button', { name: 'Visão geral' })).toHaveAttribute('aria-pressed', 'true');

    await page.getByTestId('building-b').click();
    await expect(page.getByTestId('building-b')).toHaveAttribute('aria-pressed', 'true');
    expect(param(page, 'building')).toBe('b');
    await expect(page.getByTestId('floor-plan')).toHaveAttribute('data-floor', 'b-f1');

    await page.getByTestId('poi-spa').click();
    await expect(page.getByTestId('poi-spa')).toHaveAttribute('aria-pressed', 'true');
    expect(param(page, 'place')).toBe('spa');
    await expect(page.locator('.r3d-plan-card__poi')).toContainText(/Spa a \d+ min/);

    await page.reload();
    await expectPlanInteractive(page);
    await expect(page.getByTestId('poi-spa')).toHaveAttribute('aria-pressed', 'true');

    await places(page).getByRole('button', { name: 'Visão geral' }).click();
    for (const k of ['place', 'building', 'floor']) expect(param(page, k), k).toBeNull();
    expect(errors).toEqual([]);
  });

  test('a planta vem de plan2d.url (SVG servido)', async ({ page }) => {
    test.skip(!compose, 'o vite preview local não publica os SVGs (compose: API; Pages: plans:export)');
    const res = await page.request.get(`/assets/${SLUG}/plans/a-f1.svg`);
    expect(res.status()).toBe(200);
    expect(res.headers()['content-type']).toContain('image/svg+xml');
    const loaded = page.waitForResponse((r) => r.url().endsWith(`/assets/${SLUG}/plans/a-f1.svg`));
    await page.goto(resortUrl(DS01, { view: 'plan' }));
    expect((await loaded).status()).toBe(200);
    await expect(page.getByTestId('plan-error')).toHaveCount(0);
  });

  test('teclado na planta: setas movem o foco e Enter seleciona', async ({ page }) => {
    await page.goto(resortUrl(DS01, { view: 'plan', floor: FREE_ROOM.floorId }));
    await expectPlanInteractive(page);
    const stop = page.getByTestId('floor-plan').locator('[role="button"][tabindex="0"]');
    await expect(stop).toHaveCount(1);
    await stop.focus();
    const first = await page.evaluate(() => document.activeElement?.getAttribute('data-testid'));
    await page.keyboard.press('ArrowRight');
    const second = await page.evaluate(() => document.activeElement?.getAttribute('data-testid'));
    expect(second).not.toBe(first);
    await page.keyboard.press('Enter');
    expect(`room-${param(page, 'room')}`).toBe(second);
  });

  test('navegação guiada no 3D: POI, rótulos, zoom com limites, próximo livre e visão geral', async ({ page }, info) => {
    test.skip(isNoWebgl(info.project.name), 'sem WebGL não há cena');
    const errors = collectErrors(page);
    // Câmera sem animação: o limite de zoom fica determinístico.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(resortUrl(DS01, { view: '3d' }));
    await waitForMark(page, MARKS.sceneReady, 30_000);
    const scene = page.getByTestId('scene-viewport');
    await expect(scene).toBeVisible();
    // Sem pan/zoom livre: a roda do mouse não aproxima; zoom só pelos botões, dentro do manifesto.
    const zoomIn = scene.getByRole('button', { name: 'Aproximar' });
    const zoomOut = scene.getByRole('button', { name: 'Afastar' });
    for (let i = 0; i < 20 && (await zoomIn.getAttribute('aria-disabled')) !== 'true'; i++) await zoomIn.click({ force: true });
    await expect(zoomIn).toHaveAttribute('aria-disabled', 'true');
    await expect(zoomOut).not.toHaveAttribute('aria-disabled', 'true');
    for (let i = 0; i < 20 && (await zoomOut.getAttribute('aria-disabled')) !== 'true'; i++) await zoomOut.click({ force: true });
    await expect(zoomOut).toHaveAttribute('aria-disabled', 'true');

    await page.getByTestId('poi-spa').click();
    expect(param(page, 'place')).toBe('spa');
    await page.getByTestId('building-b').click();
    await expect(scene.locator('[data-testid^="scene-room-B-"]').first()).toBeAttached();
    await expect(scene.locator('[data-testid^="scene-room-A-"]')).toHaveCount(0);

    await scene.getByRole('button', { name: /Próximo (quarto disponível|livre)/ }).click();
    await expect.poll(() => param(page, 'room')).toMatch(/^[ABC]-\d{3}$/);
    await scene.getByRole('button', { name: 'Voltar à visão geral' }).click();
    expect(param(page, 'building')).toBeNull();
    expect(param(page, 'place')).toBeNull();
    expect(errors).toEqual([]);
  });

  test('entrar e sair do 3D cinco vezes não acumula canvas nem erros', async ({ page }, info) => {
    test.skip(isNoWebgl(info.project.name), 'sem WebGL não há cena');
    const errors = collectErrors(page);
    await page.goto(resortUrl(DS01, { view: 'plan' }));
    await expectPlanInteractive(page);
    for (let i = 0; i < 5; i++) {
      await views(page).getByRole('radio', { name: /3D/ }).click();
      await expect(page.getByTestId('scene-viewport')).toBeVisible({ timeout: 30_000 });
      await expect(page.locator('canvas[data-testid="scene-canvas"]')).toHaveCount(1);
      await views(page).getByRole('radio', { name: /^Planta/ }).click();
      await expect(page.locator('canvas[data-testid="scene-canvas"]')).toHaveCount(0);
    }
    await expectPlanInteractive(page);
    expect(errors).toEqual([]);
  });

  test('sem WebGL: POIs, lista, "Ver na planta" e preço sem 3D', async ({ page }, info) => {
    test.skip(!isNoWebgl(info.project.name), 'fluxo exclusivo do perfil sem WebGL');
    const errors = collectErrors(page);
    // Link compartilhado pedindo 3D cai na planta.
    await page.goto(resortUrl(DS01, { view: '3d' }));
    await expectPlanInteractive(page);
    await expect(page.locator('canvas')).toHaveCount(0);
    await expect(page.getByTestId('banner-no-webgl')).toBeVisible();
    await page.getByTestId('poi-main-pool').click();
    await expect(page.locator('.r3d-plan-card__poi')).toContainText(/min/);
    await views(page).getByRole('radio', { name: 'Lista' }).click();
    const card = page.locator('[data-testid^="category-"]').first();
    await expect(card).toContainText(/R\$\s[\d.]+\/noite/);
    await card.getByRole('button', { name: 'Ver na planta' }).click();
    await expectPlanInteractive(page);
    const room = param(page, 'room')!;
    await expect(page.getByTestId(`room-${room}`)).toHaveAttribute('data-state', 'selected');
    await expect(page.getByRole('region', { name: 'Ação principal' })).toContainText(/no total/);
    expect(errors).toEqual([]);
  });

  test('tema do tenant aplicado e diferente por resort; sem quartos do outro tenant', async ({ page }) => {
    const brand = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--color-brand-primary').trim().toLowerCase());
    await page.goto(`/${SLUG}?view=plan`);
    await expectPlanInteractive(page);
    const demo = await brand();
    const demoName = await page.getByRole('heading', { level: 1 }).locator('img').getAttribute('alt');
    await page.goto('/resort-teste?view=plan');
    await expectPlanInteractive(page);
    await expect.poll(brand).not.toBe(demo);
    expect(await page.getByRole('heading', { level: 1 }).locator('img').getAttribute('alt')).not.toBe(demoName);
    await expect(page.getByTestId('building-b')).toHaveCount(0);
    await expect(page.locator('[data-testid^="room-B-"]')).toHaveCount(0);
    expect(await seriousAxeViolations(page), 'axe resort-teste').toEqual([]);
    // Parâmetros de outro tenant na URL não trazem nada dele.
    await page.goto('/resort-teste?view=plan&room=B-201&building=b');
    await expectPlanInteractive(page);
    await expect(page.locator('[data-testid^="room-B-"]')).toHaveCount(0);
    if (compose) expect((await page.request.get('/assets/resort-teste/plans/b-f1.svg')).status()).toBe(404);
  });

  test('es e en: sem chave crua e com html lang correto', async ({ page }) => {
    for (const lang of ['es', 'en']) {
      await page.goto(resortUrl(DS01, { view: 'plan', lang }));
      await expectPlanInteractive(page);
      await expect(page.locator('html')).toHaveAttribute('lang', lang);
      expect(await page.locator('body').innerText()).not.toMatch(/\b(view|place|floor|plan|state|room|search|legend|actionBar|list|scene|header)\.[a-z][A-Za-z.]+/);
    }
  });

  test('resort inexistente: estado 404 sem dados de outro resort', async ({ page }) => {
    await page.goto('/resort-que-nao-existe');
    await expect(page.getByTestId('state-not-found')).toBeVisible();
    await expect(page.getByTestId('floor-plan')).toHaveCount(0);
  });

  test('axe: 3D pronto e quarto selecionado sem violações serious/critical', async ({ page }, info) => {
    await page.goto(resortUrl(DS01, { view: isNoWebgl(info.project.name) ? 'plan' : '3d', room: FREE_ROOM.number }));
    if (isNoWebgl(info.project.name)) await expectPlanInteractive(page);
    else {
      await waitForMark(page, MARKS.sceneReady, 30_000);
      await expect(page.getByTestId('scene-viewport')).toBeVisible();
    }
    // S1-QA-D01 (aberto): rótulos da cena ficam sob os controles de câmera; o axe acusa target-size de forma
    // intermitente neles. Só essa combinação é tolerada, até a correção.
    const violations = (await seriousAxeViolations(page)).filter(
      (v) => !(v.id === 'target-size' && v.nodes.every((n) => /scene-(room|poi)-/.test(n))),
    );
    expect(violations).toEqual([]);
  });

  test('3D: nenhum rótulo visível fica sob os controles de câmera', async ({ page }, info) => {
    test.skip(info.project.name !== 'android-mid', 'medido no viewport de celular');
    // S1-QA-D01 (aberto). `test.fail` passa a acusar "passou inesperadamente" quando o defeito for corrigido.
    test.fail();
    await page.goto(resortUrl(DS01, { view: '3d' }));
    await waitForMark(page, MARKS.sceneReady, 30_000);
    await expect(page.getByTestId('scene-poi-spa')).toBeVisible();
    const covered = await page.evaluate(() => {
      const controls = [...document.querySelectorAll('.r3d-scene__controls > *')].map((e) => e.getBoundingClientRect());
      return [...document.querySelectorAll<HTMLElement>('.r3d-scene__labels > button')]
        .filter((e) => getComputedStyle(e).visibility === 'visible')
        .filter((e) => {
          const a = e.getBoundingClientRect();
          return controls.some((b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom);
        })
        .map((e) => e.dataset.testid);
    });
    expect(covered).toEqual([]);
  });
});

/** Falhas simuladas por interceptação de rede: só contra o compose (no preview o MSW responde no service worker). */
test.describe('S1 · falhas', () => {
  test.skip(!compose, 'precisa de E2E_BASE_URL (sem service worker de mock)');

  test('falha ao baixar o modelo 3D volta à planta com aviso e permite tentar de novo', async ({ page }, info) => {
    test.skip(isNoWebgl(info.project.name), 'sem WebGL não há cena');
    await page.route(/\.glb$/, (r) => r.fulfill({ status: 500 }));
    await page.goto(resortUrl(DS01, { view: '3d' }));
    await expect(page.getByTestId('banner-scene-error')).toBeVisible();
    await expectPlanInteractive(page);
    expect(param(page, 'view')).toBe('plan');
    await page.unroute(/\.glb$/);
    await page.getByRole('button', { name: 'Tentar o 3D de novo' }).click();
    await waitForMark(page, MARKS.sceneReady, 30_000);
    await expect(page.getByTestId('scene-viewport')).toBeVisible();
  });

  test('motor indisponível: estado de erro sem nenhum preço', async ({ page }) => {
    await page.route(/availability-search$/, (r) =>
      r.fulfill({ status: 503, contentType: 'application/problem+json', body: JSON.stringify({ type: 'urn:test', title: 'down', status: 503, code: 'engine-unavailable' }) }),
    );
    await page.goto(resortUrl(DS01, { view: 'plan' }));
    await expect(page.getByTestId('state-engine-error')).toBeVisible({ timeout: 30_000 });
    expect(await page.locator('body').innerText()).not.toContain('R$');
  });

  test('plan2d.url fora do ar: a planta continua gerada do manifesto', async ({ page }) => {
    await page.route(/\/plans\/.+\.svg$/, (r) => r.fulfill({ status: 404 }));
    await page.goto(resortUrl(DS01, { view: 'plan' }));
    await expectPlanInteractive(page);
  });
});
