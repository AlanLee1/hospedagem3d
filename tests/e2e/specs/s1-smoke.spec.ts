import { type Page, expect, test } from '@playwright/test';
import { DS01, DS02, FREE_ROOM, SLUG, resortUrl } from '../fixtures/scenarios';
import { MARKS, analyticsNames, expectPlanInteractive, seriousAxeViolations, waitForMark, webglContexts } from '../fixtures/app';

/**
 * Fumaça de S1 (F1-QA): abrir o resort, planta 2D interativa, lista, troca para 3D quando há WebGL
 * e planta oculta quando o 3D está pronto. No projeto sem-webgl, o mesmo fluxo termina no 2D + lista.
 */
const isNoWebgl = (projectName: string) => projectName.startsWith('sem-webgl');
/** Breakpoint lg do C1/C2 (≥ 1024 px). */
const isLg = (page: Page) => (page.viewportSize()?.width ?? 0) >= 1024;

test.describe('S1 · fumaça', () => {
  test('perfil sem-webgl realmente não tem WebGL (teste de guarda)', async ({ page }, info) => {
    test.skip(!isNoWebgl(info.project.name), 'guarda só vale no perfil sem WebGL');
    await page.goto('/');
    expect(await webglContexts(page)).toEqual({ webgl2: false, webgl: false });
  });

  /**
   * Modo inicial sem `view` na URL segue a regra do produto (`defaultViewMode`, packages/domain):
   * 3D em lg+ com WebGL e rede normal; planta no celular, sem WebGL ou com rede lenta (faixa "slow").
   * O teste não depende da velocidade da rede (F1-OPS-P01): aceita os dois ramos da regra em lg+,
   * desde que a tela mostre o modo coerente com o sinal de rede lenta.
   */
  test('/ abre o resort demo no modo inicial da regra', async ({ page }, info) => {
    await page.goto('/');
    await expect(page).toHaveURL(new RegExp(`/${SLUG}(\\?|$)`));
    const views = page.getByRole('radiogroup', { name: 'Como ver o resort' });
    const checked = views.locator('[role="radio"][aria-checked="true"]');
    await expect(checked).toHaveCount(1);

    if (!isLg(page) || isNoWebgl(info.project.name)) {
      await expect(checked).toHaveText(/Planta/);
      await expectPlanInteractive(page);
      return;
    }
    // lg+ com WebGL: 3D, salvo se o app sinalizou rede lenta.
    await expect(checked).toHaveText(/3D|Planta/);
    if (/3D/.test(await checked.innerText())) {
      await waitForMark(page, MARKS.sceneReady, 30_000);
      await expect(page.getByTestId('scene-viewport')).toBeVisible();
      await expect(page.locator('section.r3d-plan-card')).toBeHidden();
    } else {
      await expect(page.getByTestId('banner-slow')).toBeVisible();
      await expectPlanInteractive(page);
    }
  });

  test('/resort-demo?view=plan abre na planta em qualquer perfil', async ({ page }) => {
    await page.goto(resortUrl(DS01, { view: 'plan' }));
    await expectPlanInteractive(page);
    await expect(page.locator('section.r3d-plan-card')).toBeVisible();
  });

  test('planta interativa, lista e 3D com estado na URL', async ({ page }, info) => {
    const noWebgl = isNoWebgl(info.project.name);

    // 1. Abrir /resort-demo com a busca DS-02 na URL; planta 2D desenhada e aceitando toque.
    await page.goto(resortUrl(DS02, { view: 'plan' }));
    await expectPlanInteractive(page);
    expect(await page.evaluate((n) => performance.getEntriesByName(n).length, MARKS.plan2dInteractive)).toBe(1);

    // 2. Planta interativa: trocar de andar, tocar num quarto livre, seleção vai para a URL e para a barra de ação.
    await page.getByRole('radiogroup', { name: /andar/i }).getByRole('radio', { name: new RegExp(`^${FREE_ROOM.floorLabel}`) }).click();
    const room = page.getByTestId(`room-${FREE_ROOM.number}`);
    await expect(room).toHaveAttribute('data-state', 'available');
    await expect(room).toHaveAttribute('aria-label', /R\$\s?[\d.]+ por noite/);
    await room.click();
    await expect(room).toHaveAttribute('data-state', 'selected');
    await expect(page).toHaveURL(new RegExp(`[?&]room=${FREE_ROOM.number}(&|$)`));
    // Barra de ação (só no celular; some em lg+): preço por noite e total sem clique. Intl usa espaço não separável.
    if ((page.viewportSize()?.width ?? 0) < 1024) {
      const bar = page.getByRole('region', { name: 'Ação principal' });
      await expect(bar).toContainText(new RegExp(`Ver ${FREE_ROOM.number} · R\\$\\s[\\d.]+/noite`));
      await expect(bar).toContainText(/R\$\s[\d.]+ no total/);
    }

    // 3. Lista: categorias com preço por noite e total visíveis sem clique.
    // C2 ViewModeSwitch: variante `three` em sm/md (Planta, 3D, Lista); `two` em lg+ (3D, Planta 2D) com a
    // Lista no link "Ver em lista" do header.
    const views = page.getByRole('radiogroup', { name: 'Como ver o resort' });
    if (isLg(page)) {
      await expect(views.getByRole('radio')).toHaveText(['3D', 'Planta 2D']);
      await page.getByRole('banner').getByRole('button', { name: 'Ver em lista' }).click();
    } else {
      await expect(views.getByRole('radio')).toHaveText([/Planta/, /3D/, 'Lista']);
      await views.getByRole('radio', { name: 'Lista' }).click();
    }
    await expect(page).toHaveURL(/[?&]view=list(&|$)/);
    const cards = page.locator('[data-testid^="category-"]');
    await expect(cards.first()).toBeVisible();
    expect(await cards.count()).toBeGreaterThanOrEqual(1);
    await expect(cards.filter({ hasText: /R\$\s[\d.]+\/noite · R\$\s[\d.]+ no total/ }).first()).toBeVisible();

    // 4. 3D: com WebGL troca e esconde a planta quando pronto; sem WebGL fica indisponível com aviso.
    const threeD = views.getByRole('radio', { name: /3D/ });
    if (noWebgl) {
      await expect(threeD).toHaveAttribute('aria-disabled', 'true');
      await expect(page.getByTestId('banner-no-webgl')).toBeVisible();
      expect(await analyticsNames(page)).toContain('webgl_unavailable');
      await views.getByRole('radio', { name: 'Planta' }).click();
      await expectPlanInteractive(page);
      await expect(page.getByTestId(`room-${FREE_ROOM.number}`)).toHaveAttribute('data-state', 'selected');
      return;
    }
    await threeD.click();
    await expect(page).toHaveURL(/[?&]view=3d(&|$)/);
    await waitForMark(page, MARKS.sceneReady, 30_000);
    const viewport = page.getByTestId('scene-viewport');
    await expect(viewport).toBeVisible();
    await expect(viewport.locator('canvas')).toHaveCount(1);
    await expect(page.locator('section.r3d-plan-card')).toBeHidden();
    expect(await analyticsNames(page)).toContain('scene_loaded');

    // 5. Recarregar restaura visão 3D, seleção, andar e busca.
    const before = new URL(page.url());
    await page.reload();
    await waitForMark(page, MARKS.sceneReady, 30_000);
    const after = new URL(page.url());
    for (const k of ['checkIn', 'checkOut', 'adults', 'childrenAges', 'room', 'floor', 'view']) {
      expect(after.searchParams.get(k), k).toBe(before.searchParams.get(k));
    }
    await expect(views.getByRole('radio', { name: /3D/ })).toHaveAttribute('aria-checked', 'true');
    await expect(page.locator('section.r3d-plan-card')).toBeHidden();
  });

  test('axe: sem violações serious/critical na planta e na lista', async ({ page }) => {
    await page.goto(resortUrl(DS01, { view: 'plan' }));
    await expectPlanInteractive(page);
    // F1-FE-D04: a página tem um único h1 (nome do resort).
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    expect(await seriousAxeViolations(page), 'planta').toEqual([]);
    await page.goto(resortUrl(DS01, { view: 'list' }));
    await expect(page.locator('[data-testid^="category-"]').first()).toBeVisible();
    expect(await seriousAxeViolations(page), 'lista').toEqual([]);
  });
});
