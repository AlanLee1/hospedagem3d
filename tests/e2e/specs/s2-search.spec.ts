import { type Page, expect, test } from '@playwright/test';
import { DS01, DS02, DS03, DS06, FREE_ROOM, resortUrl } from '../fixtures/scenarios';
import { MARKS, expectPlanInteractive, seriousAxeViolations, waitForMark } from '../fixtures/app';
import { engine, matchedOnPlan, matchedOnScene, goParams, searches } from '../fixtures/search';

/** Fatia S2 (S2-QA): buscar e filtrar (DS-01 a DS-10). Roda contra o mock (preview) e contra o compose. */
const isNoWebgl = (name: string) => name.startsWith('sem-webgl');
const isLg = (page: Page) => (page.viewportSize()?.width ?? 0) >= 1024;
const param = (page: Page, k: string) => new URL(page.url()).searchParams.get(k);
const PRICE = /R\$\s?[\d.]+/;

/** Abre o painel de filtros do breakpoint; no celular devolve a folha, no desktop a coluna. */
async function filterPanel(page: Page) {
  if (isLg(page)) return page.getByTestId('filters-side');
  await page.getByTestId('filters-open').click();
  return page.getByTestId('filters-sheet');
}

async function applyFilters(page: Page) {
  if (!isLg(page)) await page.getByTestId('filters-apply').click();
}

async function listMatching(page: Page): Promise<{ header: number; cards: number }> {
  await expect(page.locator('[data-testid^="category-"]').first()).toBeVisible();
  // A lista aparece antes da resposta (contagem provisória de 120): esperar preço ou esgotado.
  await expect(page.locator('.r3d-card__price, .r3d-card__soldout').first()).toBeVisible();
  const header = Number((await page.locator('#r3d-list-title').innerText()).match(/\d+/)?.[0]);
  const texts = await page.locator('.r3d-card__free').allInnerTexts();
  return { header, cards: texts.reduce((n, t) => n + Number(t.match(/\d+/)?.[0] ?? 0), 0) };
}

const SYNC_CASES: { id: string; params: Record<string, string>; allowed?: RegExp; mayBeEmpty?: boolean; stay?: typeof DS01; composeOnly?: boolean }[] = [
  { id: 'DS-07 acessível + térreo', params: { accessible: '1', floors: '0' }, allowed: /^[ABC]-10[12]$/, mayBeEmpty: true },
  {
    id: 'DS-07 com quartos livres (compose)',
    params: { accessible: '1', floors: '0' },
    allowed: /^[ABC]-10[12]$/,
    stay: { ...DS01, checkIn: '2027-03-17', checkOut: '2027-03-19' },
    composeOnly: true,
  },
  { id: 'DS-08 pet + lago', params: { roomView: 'lake', pet: '1' }, allowed: /^A-4(09|10)$/ },
  { id: 'vista piscina', params: { roomView: 'pool' } },
  { id: 'preço 800 a 1200', params: { priceMin: '800', priceMax: '1200' } },
];

test.describe('S2 · sincronia 3D, planta e lista', () => {
  for (const c of SYNC_CASES) {
    test(`${c.id}: mesmo conjunto de quartos nas três visões`, async ({ page }, info) => {
      test.skip(!!c.composeOnly && !process.env.E2E_BASE_URL, 'o mock só tem as datas gravadas');
      test.setTimeout(120_000);
      await page.goto(resortUrl(c.stay ?? DS01, { ...c.params, view: 'plan' }));
      await expectPlanInteractive(page);
      // A planta aparece antes dos preços: só ler os estados depois que o resultado chegar.
      await expect(page.locator('[data-testid^="room-"][data-state="dimmed"], [data-testid^="room-"][data-state="unavailable"]').first()).toBeAttached();
      const plan = await matchedOnPlan(page);
      // Nas datas gravadas, os acessíveis estão todos ocupados (DS-07 resulta vazio); o conjunto ainda precisa bater.
      if (!c.mayBeEmpty) expect(plan.matched.length, 'algum quarto atende').toBeGreaterThan(0);
      expect(plan.dimmed.length, 'filtro esmaece, não remove').toBeGreaterThan(0);
      expect(plan.total, 'nenhum quarto some').toBe(120);
      expect(plan.dimmedWithPrice, 'quarto esmaecido nunca mostra preço').toEqual([]);
      if (c.allowed) for (const n of plan.matched) expect(n).toMatch(c.allowed);

      await goParams(page, { view: 'list', floor: null, building: null });
      const list = await listMatching(page);
      expect(list, 'lista conta o mesmo que a planta').toEqual({ header: plan.matched.length, cards: plan.matched.length });

      if (isNoWebgl(info.project.name)) return;
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await goParams(page, { view: '3d' });
      await waitForMark(page, MARKS.sceneReady, 30_000);
      expect(await matchedOnScene(page), '3D = planta').toEqual({ matched: plan.matched, dimmed: plan.dimmed, unavailable: plan.unavailable });
    });
  }

  test('selecionado fora do filtro continua selecionado e avisa', async ({ page }) => {
    await page.goto(resortUrl(DS01, { view: 'plan', room: FREE_ROOM.number, floor: FREE_ROOM.floorId, roomView: 'pool' }));
    await expectPlanInteractive(page);
    const room = page.getByTestId(`room-${FREE_ROOM.number}`);
    await expect(room).toHaveAttribute('data-state', 'selected');
    await expect(room).toHaveAttribute('aria-label', /Fora do filtro/i);
  });

  test('contagem da lista não inclui o selecionado que está fora do filtro', async ({ page }) => {
    await page.goto(resortUrl(DS01, { view: 'list', room: FREE_ROOM.number, roomView: 'pool' }));
    const list = await listMatching(page);
    expect(list.header).toBe(list.cards);
  });
});

test.describe('S2 · preço', () => {
  test('DS-01: preço por noite e total em BRL sem clique, total = 4 noites', async ({ page }) => {
    await page.goto(resortUrl(DS01, { view: 'list' }));
    const prices = page.locator('.r3d-card__price');
    await expect(prices.first()).toBeVisible();
    expect(await prices.count()).toBeGreaterThan(1);
    for (const text of await prices.allInnerTexts()) {
      const m = text.match(/^R\$\s([\d.]+)\/noite · R\$\s([\d.]+) no total/);
      expect(m, text).not.toBeNull();
      // O valor por noite exibido é arredondado (sem centavos): tolera meio real por noite.
      expect(Math.abs(Number(m![2]!.replace(/\./g, '')) - 4 * Number(m![1]!.replace(/\./g, '')))).toBeLessThanOrEqual(4);
    }
  });
});

test.describe('S2 · busca e URL', () => {
  test('DS-02: formulário envia as idades, grava na URL; recarregar, voltar e link restauram', async ({ page, context }) => {
    await engine(page);
    await page.goto(resortUrl(DS01, { view: 'plan' }));
    await expectPlanInteractive(page);
    await (isLg(page) ? page.locator('.r3d-summary__field').first() : page.getByRole('button', { name: 'Alterar' })).click();
    const form = page.getByTestId('search-form');
    await expect(form).toBeVisible();
    const more = form.getByRole('button', { name: /Adicionar.*Crianças|Crianças.*(mais|Adicionar)/i });
    await more.click();
    await more.click();
    const ages = form.locator('select');
    await expect(ages).toHaveCount(2);
    await expect(ages.first(), 'sem idade pré-selecionada').toHaveValue('');
    const before = (await searches(page)).length;
    await form.locator('button[type="submit"]').click();
    await expect(ages.first()).toHaveAttribute('aria-invalid', 'true');
    expect((await searches(page)).length, 'idade vazia não chama o motor').toBe(before);
    await ages.nth(0).selectOption('4');
    await ages.nth(1).selectOption('9');
    await form.locator('button[type="submit"]').click();
    await expect(form).toBeHidden();
    expect(param(page, 'childrenAges')).toBe('4,9');
    expect((await searches(page)).at(-1)?.occupancy).toEqual({ adults: 2, childrenAges: [4, 9] });

    await page.reload();
    await expectPlanInteractive(page);
    expect(param(page, 'childrenAges')).toBe('4,9');
    await expect(page.locator('body')).toContainText(/2 crianças/);
    await page.goBack();
    await expect.poll(() => param(page, 'childrenAges')).toBeNull();
    await expect(page.locator('body')).not.toContainText(/2 crianças/);
    await page.goForward();
    await expect(page.locator('body')).toContainText(/2 crianças/);
    const shared = await context.newPage();
    await shared.goto(page.url());
    await expectPlanInteractive(shared);
    await expect(shared.locator('body')).toContainText(/2 crianças/);
  });

  test('filtros pela interface: URL, chips, recarregar, voltar e limpar', async ({ page }) => {
    await page.goto(resortUrl(DS01, { view: 'plan' }));
    await expectPlanInteractive(page);
    const panel = await filterPanel(page);
    await panel.getByRole('button', { name: 'Quarto acessível' }).click();
    await panel.getByRole('button', { name: 'Térreo', exact: true }).click();
    await applyFilters(page);
    await expect.poll(() => param(page, 'accessible')).toBe('1');
    expect(param(page, 'floors')).toBe('0');
    const chips = page.getByTestId('active-filters');
    await expect(chips).toContainText('Térreo');
    await page.reload();
    await expectPlanInteractive(page);
    await expect(chips).toContainText('Quarto acessível');
    await page.goBack();
    // Folha aplica tudo de uma vez; a coluna do desktop grava um passo por filtro.
    await expect.poll(() => param(page, 'floors')).toBeNull();
    await page.goForward();
    await chips.getByRole('button', { name: 'Limpar filtros' }).click();
    await expect(chips).toHaveCount(0);
    for (const k of ['accessible', 'floors']) expect(param(page, k)).toBeNull();
  });

  test('DS-03: bordas de idade 0 e 17 aceitas', async ({ page }) => {
    await page.goto(resortUrl(DS03, { view: 'list' }));
    await expect(page.locator('.r3d-card__price').first()).toBeVisible();
    await expect(page.getByTestId('banner-invalid-params')).toHaveCount(0);
  });

  test('DS-04 e DS-05: parâmetros inválidos na URL não chamam o motor', async ({ page }) => {
    await engine(page);
    const invalid: Record<string, string>[] = [{ childrenAges: '18' }, { childrenAges: '-1' }, { checkOut: DS01.checkIn }, { checkIn: '2020-01-01' }];
    for (const bad of invalid) {
      await page.goto(resortUrl(DS01, { view: 'plan', ...bad }));
      await expect(page.getByTestId('banner-invalid-params')).toBeVisible();
      await expectPlanInteractive(page);
      expect(await searches(page)).toEqual([]);
      expect(await page.locator('body').innerText()).not.toMatch(PRICE);
    }
  });

  test('DS-05: formulário bloqueia saída <= entrada antes de enviar', async ({ page }) => {
    await engine(page);
    await page.goto(resortUrl(DS01, { view: 'plan' }));
    await expectPlanInteractive(page);
    await (isLg(page) ? page.locator('.r3d-summary__field').first() : page.getByRole('button', { name: 'Alterar' })).click();
    const form = page.getByTestId('search-form');
    const before = (await searches(page)).length;
    await form.locator('input[type="date"]').nth(1).fill(DS01.checkIn);
    await form.locator('button[type="submit"]').click();
    await expect(form.locator('input[aria-invalid="true"]')).toBeFocused();
    expect((await searches(page)).length).toBe(before);
    await page.keyboard.press('Escape');
    await expect(form).toBeHidden();
  });
});

test.describe('S2 · estados', () => {
  test('DS-06: grupo grande demais, com explicação e ação, sem preço', async ({ page }) => {
    await page.goto(resortUrl(DS06, { view: 'plan' }));
    await expect(page.getByTestId('state-occupancy-exceeded')).toBeVisible();
    await expect(page.getByTestId('state-occupancy-exceeded').getByRole('button')).toBeVisible();
    expect(await page.getByRole('main').innerText()).not.toMatch(PRICE);
    expect(await seriousAxeViolations(page)).toEqual([]);
  });

  test('DS-09: esgotado, com saída para ver a planta toda indisponível', async ({ page }) => {
    await engine(page, 'sold-out');
    await page.goto(resortUrl(DS01, { view: 'plan' }));
    const state = page.getByTestId('state-no-availability');
    await expect(state).toBeVisible();
    expect(await page.getByRole('main').innerText()).not.toMatch(PRICE);
    expect(await seriousAxeViolations(page)).toEqual([]);
    await state.getByRole('button', { name: /planta/i }).click();
    await expectPlanInteractive(page);
    await expect(page.locator('[data-testid^="room-"][data-state="available"]')).toHaveCount(0);
  });

  test('vazio por filtros: tudo esmaecido, faixa e limpar', async ({ page }) => {
    await page.goto(resortUrl(DS01, { view: 'plan', roomView: 'lake', accessible: '1', floor: FREE_ROOM.floorId }));
    await expectPlanInteractive(page);
    await expect(page.getByTestId('banner-no-match')).toBeVisible();
    await expect(page.locator('[data-testid^="room-"][data-state="available"]')).toHaveCount(0);
    await expect(page.locator('[data-testid^="room-"][data-state="dimmed"]').first()).toBeAttached();
    expect(await seriousAxeViolations(page)).toEqual([]);
    await page.getByTestId('banner-no-match').getByRole('button').click();
    await expect(page.getByTestId('banner-no-match')).toHaveCount(0);
  });

  test('stale: aviso e ressalva no preço', async ({ page }) => {
    await engine(page, 'stale');
    await page.goto(resortUrl(DS01, { view: 'list' }));
    await expect(page.getByTestId('banner-stale')).toBeVisible();
    await expect(page.locator('.r3d-card__price').first()).toContainText(/pode ter mudado/i);
    expect(await seriousAxeViolations(page)).toEqual([]);
  });

  for (const [scenario, testId] of [
    ['down', 'state-engine-error'],
    ['slow', 'state-engine-error'],
    ['invalid', 'state-engine-error'],
    ['service-unavailable', 'state-service-error'],
  ] as const) {
    test(`DS-10: ${scenario} mostra erro, nenhum preço, filtros ficam na URL`, async ({ page }) => {
      await engine(page, scenario);
      await page.goto(resortUrl(DS01, { view: 'plan', accessible: '1' }));
      await expect(page.getByTestId(testId)).toBeVisible({ timeout: 30_000 });
      expect(await page.locator('body').innerText()).not.toMatch(PRICE);
      expect(param(page, 'accessible')).toBe('1');
      expect(await seriousAxeViolations(page)).toEqual([]);
    });
  }

  test('DS-10: resposta lenta mostra o estado de lentidão e depois os preços', async ({ page }, info) => {
    await engine(page, 'delay');
    await page.goto(resortUrl(DS01, { view: 'plan', floor: FREE_ROOM.floorId }));
    // Sem WebGL a faixa "slow" (que fala do 3D) não aparece; resta o status de carregamento dos preços.
    if (isNoWebgl(info.project.name)) await expect(page.getByRole('status').filter({ hasText: /Buscando preços/ })).toBeVisible();
    else await expect(page.getByTestId('banner-slow')).toBeVisible();
    await expect(page.locator('[data-testid^="room-"][aria-label*="R$"]').first()).toBeAttached({ timeout: 20_000 });
  });
});

test.describe('S2 · acessibilidade dos painéis', () => {
  test('axe: formulário, painel de filtros e resultado filtrado', async ({ page }) => {
    await page.goto(resortUrl(DS02, { view: 'plan', roomView: 'pool' }));
    await expectPlanInteractive(page);
    expect(await seriousAxeViolations(page), 'planta filtrada').toEqual([]);
    await (isLg(page) ? page.locator('.r3d-summary__field').first() : page.getByRole('button', { name: 'Alterar' })).click();
    await expect(page.getByTestId('search-form')).toBeVisible();
    expect(await seriousAxeViolations(page), 'formulário').toEqual([]);
    await page.keyboard.press('Escape');
    const panel = await filterPanel(page);
    await expect(panel).toBeVisible();
    expect(await seriousAxeViolations(page), 'filtros').toEqual([]);
    const small = await panel.locator('button, input, select').evaluateAll((els) =>
      els.map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0 && (r.height < 43.5 || r.width < 43.5)).length,
    );
    expect(small, 'alvos < 44 px').toBe(0);
  });

  test('es e en: painel de filtros sem chave crua', async ({ page }) => {
    for (const lang of ['es', 'en']) {
      await page.goto(resortUrl(DS02, { view: 'list', roomView: 'pool', lang }));
      await expect(page.locator('[data-testid^="category-"]').first()).toBeVisible();
      if (!isLg(page)) await page.getByTestId('filters-open').click();
      expect(await page.locator('body').innerText()).not.toMatch(/\b(filters|search|state|list|viewType|boardType)\.[a-z][A-Za-z.]+/);
    }
  });
});
