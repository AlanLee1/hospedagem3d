import { type Page, expect, test } from '@playwright/test';
import { DS01, DS02, SLUG, resortUrl } from '../fixtures/scenarios';
import { MARKS, expectPlanInteractive, seriousAxeViolations, waitForMark } from '../fixtures/app';
import { engine, goParams } from '../fixtures/search';
import { ROOMS, apiOffers, apiRoom, brl, captureApi, expectNoHorizontalScroll, flat, hiddenOnFocus, smallTargets, withTourMedia } from '../fixtures/decide';

/** Fatia S3 (S3-QA): card do quarto, tour, comparação, lista equivalente e resumo. Mock (preview) e compose. */
const isNoWebgl = (name: string) => name.startsWith('sem-webgl');
const isLg = (page: Page) => (page.viewportSize()?.width ?? 0) >= 1024;
const param = (page: Page, k: string) => new URL(page.url()).searchParams.get(k);
const compareParam = (page: Page) => param(page, 'compare')?.split(',') ?? [];
const card = (page: Page) => page.getByTestId('room-card');
const url = (extra: Record<string, string> = {}) => resortUrl(DS01, extra);
const roomUrl = (extra: Record<string, string> = {}) => url({ view: 'plan', room: 'A-403', floor: 'a-f4', ...extra });
const ids = (...numbers: (keyof typeof ROOMS)[]) => numbers.map((n) => ROOMS[n]).join(',');
const RAW_KEY = /\b(roomCard|tour|compare|summary|list|legend|viewType|boardType|state)\.[a-z][A-Za-z.]+/;

test.beforeEach(async ({ page }, info) => {
  await captureApi(page);
  // Mobile do envelope é 390 px (o Pixel 5 tem 393).
  if (!info.project.name.startsWith('desktop')) await page.setViewportSize({ width: 390, height: 844 });
});

async function openCard(page: Page, extra: Record<string, string> = {}) {
  await page.goto(roomUrl(extra));
  await expect(card(page)).toBeVisible();
  await expect(card(page).locator('.r3d-room__facts')).toBeVisible();
}

const categoryOf = (page: Page, code: string) => page.getByTestId(`category-${code}`);
async function showRooms(page: Page, code: string) {
  const category = categoryOf(page, code);
  const toggle = category.getByRole('button', { name: /^(Ver \d+ quartos?|Ocultar quartos)$/ });
  await expect(toggle).toBeVisible();
  if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
  return category;
}

test.describe('S3 · card do quarto', () => {
  test('link com room abre o card com preço do C3, fatos, distâncias e sem tour inventado', async ({ page }) => {
    const requested: string[] = [];
    page.on('request', (r) => requested.push(decodeURIComponent(r.url())));
    await openCard(page);
    const detail = await apiRoom(page, ROOMS['A-403']);
    const offers = await apiOffers(page, ROOMS['A-403']);
    const cheapest = [...offers].sort((a, b) => a.nightlyFrom.amount - b.nightlyFrom.amount)[0]!;
    await expect(page.getByTestId('room-price')).toContainText(`${brl(cheapest.nightlyFrom.amount)}/noite · ${brl(cheapest.total.amount)} no total`);
    await expect(card(page).getByRole('radio')).toHaveCount(offers.length);
    const text = await flat(card(page));
    expect(text).toContain('Quarto A-403');
    expect(text).toContain(`${detail.areaM2} m²`);
    for (const label of ['Acomoda', 'Tamanho', 'Vista', 'Andar', 'Acessível', 'Aceita pet', 'Distâncias a pé', 'Foto em breve']) expect(text, label).toMatch(new RegExp(label, 'i'));
    const walking = await card(page).locator('.r3d-room__walking li').allInnerTexts();
    expect(walking.map((t) => Number(t.match(/(\d+) min/)![1]))).toEqual(Object.values(detail.walkingMinutes).sort((a, b) => a - b));
    // Tour hoje é placeholder: sem botão, e a referência nunca vira URL.
    await expect(card(page).getByRole('button', { name: 'Ver o tour' })).toHaveCount(0);
    await expect(page.locator('[src*="PREENCHER"], [href*="PREENCHER"]')).toHaveCount(0);
    expect(requested.filter((u) => u.includes('PREENCHER'))).toEqual([]);
    expect(await card(page).evaluate((el) => el.getAttribute('role') === 'dialog'), 'folha no celular, painel no desktop').toBe(!isLg(page));
  });

  test('abrir pela planta (barra de ação no celular), fechar e voltar o foco', async ({ page }) => {
    await page.goto(url({ view: 'plan', floor: 'a-f4' }));
    await expectPlanInteractive(page);
    const tile = page.getByTestId('room-A-403');
    await expect(tile).toContainText('R$');
    await tile.click();
    await expect(tile).toHaveAttribute('data-state', 'selected');
    expect(param(page, 'room')).toBe('A-403');
    if (!isLg(page)) {
      // C2 SelectionActionBar: é o CTA que abre o card.
      await expect(card(page)).toHaveCount(0);
      const cta = page.locator('.r3d-actionbar__cta');
      await expect(cta).toContainText('Ver A-403');
      await cta.click();
      await expect(card(page)).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(cta).toBeFocused();
    } else {
      await expect(card(page)).toBeVisible();
      await card(page).getByRole('button', { name: 'Fechar' }).click();
    }
    await expect(card(page)).toHaveCount(0);
    expect(param(page, 'room'), 'fechar remove a seleção').toBeNull();
    await expect(tile).toHaveAttribute('data-state', 'available');
  });

  test('regime escolhido muda o preço e vai para o resumo; continuar desabilitado, sem handoff', async ({ page }) => {
    const handoffs: string[] = [];
    page.on('request', (r) => r.url().includes('/handoff') && handoffs.push(r.url()));
    await openCard(page);
    const offers = await apiOffers(page, ROOMS['A-403']);
    expect(offers.length).toBeGreaterThan(1);
    const second = offers[1]!;
    await card(page).getByRole('radio').nth(1).check();
    await expect(page.getByTestId('room-price')).toContainText(brl(second.total.amount));
    await card(page).getByRole('button', { name: 'Reservar este quarto' }).click();
    const summary = page.getByTestId('booking-summary');
    await expect(summary).toBeVisible();
    const text = await flat(summary);
    for (const part of ['4 noites', '2 adultos', 'A-403', brl(second.total.amount), 'O pagamento é feito no site do resort', 'Em breve']) expect(text, part).toContain(part);
    const go = summary.getByRole('button', { name: 'Continuar no site do resort' });
    await expect(go).toHaveAttribute('aria-disabled', 'true');
    const before = page.url();
    await go.click({ force: true });
    await page.waitForTimeout(300);
    expect(page.url()).toBe(before);
    expect(handoffs).toEqual([]);
    expect(await seriousAxeViolations(page), 'resumo').toEqual([]);
    await summary.getByRole('button', { name: 'Voltar' }).click();
    await expect(summary).toHaveCount(0);
    await expect(card(page)).toBeVisible();
  });

  test('quarto esgotado: sem reservar, com saída para o próximo disponível', async ({ page }) => {
    await page.goto(url({ view: 'plan', room: 'A-103', floor: 'a-f1' }));
    await expect(card(page)).toContainText('Esgotado nas datas escolhidas.');
    await expect(card(page).getByRole('button', { name: 'Reservar este quarto' })).toHaveCount(0);
    await expect(page.getByTestId('room-price')).toHaveCount(0);
    await card(page).getByRole('button', { name: 'Próximo quarto disponível' }).click();
    await expect.poll(() => param(page, 'room')).not.toBe('A-103');
    await expect(page.getByTestId('room-price')).toBeVisible();
  });

  test('axe, alvos ≥ 44 px e sem rolagem horizontal; sem WebGL não há canvas', async ({ page }, info) => {
    await openCard(page);
    await apiOffers(page, ROOMS['A-403']);
    expect(await seriousAxeViolations(page), 'card').toEqual([]);
    expect(await smallTargets(page, '[data-testid="room-card"]')).toEqual([]);
    await expectNoHorizontalScroll(page);
    if (isNoWebgl(info.project.name)) await expect(page.locator('canvas')).toHaveCount(0);
  });
});

test.describe('S3 · tour (com fotos simuladas)', () => {
  test.beforeEach(async ({ page }) => {
    await withTourMedia(page);
  });

  test('Fechar sempre visível, setas sem volta circular, erro de imagem e 360° em nova aba', async ({ page }) => {
    const external: string[] = [];
    page.on('request', (r) => r.url().includes('tour.example.test') && external.push(r.url()));
    await openCard(page);
    await card(page).getByRole('button', { name: 'Ver o tour' }).click();
    const tour = page.getByTestId('room-tour');
    const close = tour.getByRole('button', { name: 'Fechar' });
    await expect(close).toBeFocused();
    await expect(close).toBeInViewport();
    await expect(tour.locator('figcaption')).toContainText('1 de 3');
    await expect(tour.getByRole('button', { name: /anterior/i })).toHaveAttribute('aria-disabled', 'true');
    expect(await seriousAxeViolations(page), 'tour').toEqual([]);
    expect(await smallTargets(page, '[data-testid="room-tour"]')).toEqual([]);
    await expectNoHorizontalScroll(page);
    await tour.getByRole('button', { name: /próxima/i }).click();
    await expect(tour.locator('figcaption')).toContainText('2 de 3');
    await page.keyboard.press('ArrowRight');
    await expect(tour).toContainText('Não foi possível carregar esta foto.');
    await page.keyboard.press('ArrowRight');
    await expect(tour.locator('figcaption')).toContainText('3 de 3');
    await expect(tour.getByRole('button', { name: /próxima/i })).toHaveAttribute('aria-disabled', 'true');
    await page.keyboard.press('ArrowLeft');
    await expect(tour.locator('figcaption')).toContainText('2 de 3');
    const link = tour.getByRole('link', { name: /tour 360° \(nova aba\)/ });
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(link).toHaveAttribute('rel', /noopener/);
    expect(external, 'nada do passeio 360° antes do clique').toEqual([]);
  });

  test('voltar do aparelho, Esc e Fechar encerram só o tour', async ({ page }) => {
    await openCard(page);
    const shared = page.url();
    const open = card(page).getByRole('button', { name: 'Ver o tour' });
    const tour = page.getByTestId('room-tour');
    for (const leave of [() => page.goBack(), () => page.keyboard.press('Escape'), () => tour.getByRole('button', { name: 'Fechar' }).click()]) {
      await open.click();
      await expect(tour).toBeVisible();
      await leave();
      await expect(tour).toHaveCount(0);
      await expect(card(page)).toBeVisible();
      await expect(open).toBeFocused();
      expect(page.url()).toBe(shared);
    }
  });
});

test.describe('S3 · comparar', () => {
  test('até 3 pela lista, URL restaurada ao recarregar e abrir o link; 4º desabilitado com motivo', async ({ page, context }) => {
    await page.goto(url({ view: 'list' }));
    await showRooms(page, 'standard-jardim');
    await page.getByRole('button', { name: 'Comparar · C-303' }).click();
    const tray = page.getByTestId('compare-tray');
    const compareNow = tray.getByRole('button', { name: 'Comparar agora' });
    await expect(compareNow).toHaveAttribute('aria-disabled', 'true');
    await expect(tray).toContainText('Escolha mais um quarto.');
    await showRooms(page, 'suite-master');
    await page.getByRole('button', { name: 'Comparar · A-403' }).click();
    await showRooms(page, 'luxo-vista-lago');
    await page.getByRole('button', { name: 'Comparar · A-408' }).click();
    expect(compareParam(page), 'ordem de escolha = posição 1–3').toEqual([ROOMS['C-303'], ROOMS['A-403'], ROOMS['A-408']]);
    await expect(tray).toContainText('3 de 3 quartos');
    const fourth = page.getByRole('button', { name: 'Comparar · C-304' });
    await expect(fourth).toHaveAttribute('aria-disabled', 'true');
    await expect(fourth).toHaveAccessibleDescription(/Você já tem 3 quartos/);
    const full = page.url();
    await fourth.click({ force: true });
    expect(page.url()).toBe(full);
    await expect(page.getByRole('button', { name: 'Tirar da comparação · C-303' })).toHaveAttribute('aria-pressed', 'true');
    // O axe mede `target-size` na rolagem em que a página parou: um botão meio coberto por barra colada
    // acusa alvo < 24 px conforme a fonte (Linux no CI). As barras soltam só para a varredura; o foco
    // coberto tem teste próprio (S3-QA-D11) e o tamanho dos alvos é conferido por `smallTargets`.
    const unstuck = await page.addStyleTag({ content: '.r3d-header, .r3d-tray, .r3d-bottom { position: static !important; }' });
    expect(await seriousAxeViolations(page), 'lista com quartos e bandeja').toEqual([]);
    await unstuck.evaluate((el: Element) => el.remove());
    expect(await smallTargets(page, '[data-testid="compare-tray"], .r3d-room-rows')).toEqual([]);
    await expectNoHorizontalScroll(page);

    await page.reload();
    await expect(tray).toContainText('3 de 3 quartos');
    const shared = await context.newPage();
    await shared.goto(full);
    await expect(shared.getByTestId('compare-tray')).toContainText('3 de 3 quartos');
    await page.goBack();
    await expect.poll(() => compareParam(page).length).toBeLessThan(3);
  });

  test('ids desconhecidos e o 4º do link são ignorados; planta mostra a posição', async ({ page }) => {
    const unknown = '00000000-0000-4000-8000-00000000ffff';
    await page.goto(url({ view: 'plan', floor: 'a-f4', compare: `${unknown},${ids('A-408', 'A-403', 'C-303', 'C-304')}` }));
    await expectPlanInteractive(page);
    const tray = page.getByTestId('compare-tray');
    await expect(tray.locator('li')).toHaveCount(3);
    await expect(tray).not.toContainText('C-304');
    await expect(page.getByTestId('room-A-408')).toHaveAttribute('data-state', 'compared');
    await expect(page.getByTestId('room-A-403')).toHaveAttribute('aria-label', /posição 2/);
    await tray.getByRole('button', { name: 'Tirar o quarto A-408 da comparação' }).click();
    expect(compareParam(page)).toEqual([ROOMS['A-403'], ROOMS['C-303']]);
  });

  test('diferença de preço calculada do C3, só diferenças, troca de regime e remover até fechar', async ({ page }) => {
    await page.goto(url({ view: 'plan', compare: ids('A-403', 'C-303', 'C-304') }));
    const open = page.getByTestId('compare-tray').getByRole('button', { name: 'Comparar agora' });
    await open.click();
    const view = page.getByTestId('compare-view');
    await expect(view.locator('tr[data-row="area"] td').first()).toContainText('m²');
    const offers = await Promise.all([ROOMS['A-403'], ROOMS['C-303']].map((id) => apiOffers(page, id)));
    for (const board of ['breakfast', 'half-board']) {
      await view.locator('select').selectOption(board);
      const [suite, standard] = offers.map((list) => list.find((o) => o.boardType === board)!);
      const nightly = view.locator('tr[data-row="nightlyFrom"] td');
      await expect(nightly.nth(0)).toContainText(brl(suite!.nightlyFrom.amount));
      await expect(nightly.nth(0)).toContainText(`+${brl(suite!.nightlyFrom.amount - standard!.nightlyFrom.amount)} por noite`);
      await expect(nightly.nth(1)).toContainText('Menor preço');
      await expect(nightly.nth(2)).toContainText('Mesmo preço');
      const total = view.locator('tr[data-row="total"] td');
      await expect(total.nth(0)).toContainText(`+${brl(suite!.total.amount - standard!.total.amount)} no total`);
      await expect(total.nth(1)).toContainText(brl(standard!.total.amount));
    }
    await expect(view.locator('tr[data-row="nightlyFrom"] th')).toContainText('Diferente');
    expect(await seriousAxeViolations(page), 'comparação').toEqual([]);
    expect(await smallTargets(page, '[data-testid="compare-view"]')).toEqual([]);
    await expectNoHorizontalScroll(page);
    const rows = await view.locator('tbody tr').count();
    await view.getByLabel('Só as diferenças').check();
    expect(await view.locator('tbody tr').count()).toBeLessThan(rows);
    await expect(view.locator('tbody tr:not([data-differs])')).toHaveCount(0);

    await view.getByRole('button', { name: 'Reservar este quarto · C-303' }).click();
    const summary = page.getByTestId('booking-summary');
    await expect(summary).toContainText('C-303');
    await expect(summary).toContainText(brl(offers[1]!.find((o) => o.boardType === 'half-board')!.total.amount));
    await page.keyboard.press('Escape');
    await expect(summary).toHaveCount(0);
    await expect(view).toBeVisible();

    await view.getByRole('button', { name: 'Tirar o quarto C-304 da comparação' }).click();
    await expect(view.locator('thead th')).toHaveCount(2);
    await view.getByRole('button', { name: 'Tirar o quarto C-303 da comparação' }).click();
    await expect(view).toHaveCount(0);
    expect(compareParam(page)).toEqual([ROOMS['A-403']]);
  });
});

test.describe('S3 · lista equivalente', () => {
  test('ver, abrir, comparar e reservar só com a lista e o teclado', async ({ page }) => {
    await page.goto(url({ view: 'list' }));
    const category = await showRooms(page, 'suite-master');
    const row = category.getByTestId('list-room-A-403');
    for (const part of [/A-403 · 3º andar · Vista lago · .+ a \d+ min/, /Disponível · R\$ 2\.519\/noite · R\$ 10\.076 no total/]) {
      expect(await flat(row)).toMatch(part);
    }
    await row.getByRole('button', { name: 'Comparar · A-403' }).focus();
    await page.keyboard.press('Enter');
    expect(compareParam(page)).toEqual([ROOMS['A-403']]);
    const details = row.getByRole('button', { name: 'Detalhes do quarto A-403' });
    await details.focus();
    await page.keyboard.press('Enter');
    await expect(card(page)).toBeVisible();
    expect(param(page, 'room')).toBe('A-403');
    expect(param(page, 'view')).toBe('list');
    await card(page).getByRole('button', { name: 'Reservar este quarto' }).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('booking-summary')).toContainText('A-403');
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('booking-summary')).toHaveCount(0);
    if (!isLg(page)) {
      await page.keyboard.press('Escape');
      await expect(card(page)).toHaveCount(0);
      await expect(details, 'foco volta ao item de origem').toBeFocused();
    }
    // Link com room na lista: a categoria abre expandida.
    await page.goto(url({ view: 'list', room: 'C-303' }));
    await expect(page.getByTestId('list-room-C-303')).toBeVisible();
  });

  test('es e en: card, comparação e resumo sem chave crua', async ({ page }) => {
    for (const lang of ['es', 'en']) {
      await page.goto(roomUrl({ lang, compare: ids('C-303', 'C-304') }));
      await expect(card(page).locator('.r3d-room__facts')).toBeVisible();
      expect(await flat(page.locator('body'))).not.toMatch(RAW_KEY);
      await card(page).locator('.r3d-btn--cta').click();
      await expect(page.getByTestId('booking-summary')).toBeVisible();
      expect(await flat(page.getByTestId('booking-summary'))).not.toMatch(RAW_KEY);
      await page.goto(url({ view: 'plan', lang, compare: ids('C-303', 'C-304') }));
      await page.getByTestId('compare-tray').locator(':scope > button').click();
      await expect(page.getByTestId('compare-view').locator('tr[data-row="area"] td').first()).toContainText('m²');
      expect(await flat(page.getByTestId('compare-view'))).not.toMatch(RAW_KEY);
    }
  });
});

test.describe('S3 · correções da S2', () => {
  test('S2-QA-D02: preço invertido na folha não aplica nada', async ({ page }) => {
    test.skip(isLg(page), 'a folha de filtros só existe no celular');
    await page.goto(url({ view: 'list' }));
    await page.getByTestId('filters-open').click();
    const sheet = page.getByTestId('filters-sheet');
    await sheet.getByLabel('Mínimo').fill('1500');
    await sheet.getByLabel('Máximo').fill('1200');
    const apply = page.getByTestId('filters-apply');
    await expect(apply).toHaveAttribute('aria-disabled', 'true');
    await apply.click({ force: true });
    await expect(sheet).toBeVisible();
    expect([param(page, 'priceMin'), param(page, 'priceMax')]).toEqual([null, null]);
  });

  test('S2-QA-D03: 3D no desktop com filtros e bandeja mantém os controles na primeira tela', async ({ page }, info) => {
    test.skip(!isLg(page) || isNoWebgl(info.project.name), 'só desktop com 3D');
    await page.goto(url({ view: '3d', roomView: 'pool', compare: ids('C-303', 'C-304') }));
    const next = page.getByTestId('scene-viewport').getByRole('button', { name: /Próximo quarto disponível/ });
    await expect(next).toBeVisible({ timeout: 30_000 });
    const steps: Record<string, string>[] = [{}, { room: 'A-403' }];
    for (const extra of steps) {
      await goParams(page, extra);
      await expect.poll(async () => {
        const box = (await next.boundingBox())!;
        return box.y + box.height;
      }).toBeLessThanOrEqual(page.viewportSize()!.height);
    }
  });
});

test.describe('S3 · isolamento entre tenants', () => {
  test('detalhe de quarto de outro resort responde 404 e não aparece na tela', async ({ page, request }) => {
    test.skip(!process.env.E2E_BASE_URL, 'precisa da API real (compose)');
    const manifest = await (await request.get('/v1/resorts/resort-teste/scene-manifest')).json();
    const own: string = manifest.rooms[0].roomId;
    expect((await request.get(`/v1/resorts/resort-teste/rooms/${own}`)).status()).toBe(200);
    for (const [slug, room] of [['resort-teste', ROOMS['A-403']], ['resort-demo', own]] as const) {
      const res = await request.get(`/v1/resorts/${slug}/rooms/${room}?tenantId=resort-demo`);
      expect(res.status()).toBe(404);
      expect(await res.text()).not.toMatch(/areaM2|walkingMinutes|categoryId/);
    }
    // Link com ids do resort-demo aberto no resort-teste: ignorados.
    await page.goto(`/resort-teste?view=plan&compare=${ids('A-403', 'C-303')}`);
    await expectPlanInteractive(page);
    await expect(page.getByTestId('compare-tray')).toHaveCount(0);
  });
});

/** Defeitos do ciclo 1 (docs/qa/S3.md), corrigidos e mantidos como regressão. */
test.describe('S3 · regressão do ciclo 1', () => {
  test('quarto esgotado selecionado ou em comparação não mostra preço', async ({ page }) => {
    await page.goto(url({ view: 'plan', room: 'A-103', floor: 'a-f1', compare: ids('A-104') }));
    // Pré-condição: o quarto está mesmo esgotado e a busca já voltou.
    await expect(card(page)).toContainText('Esgotado nas datas escolhidas.');
    const seen = ['room-A-103', 'room-A-104'].map((id) => page.getByTestId(id));
    const texts = await Promise.all(seen.map(async (tile) => `${await tile.textContent()} ${await tile.getAttribute('aria-label')}`));
    if (!isLg(page)) texts.push((await page.locator('.r3d-actionbar__cta').textContent()) ?? '');
    await goParams(page, { view: 'list' });
    for (const id of ['list-room-A-103', 'list-room-A-104']) texts.push((await page.getByTestId(id).textContent()) ?? '');
    expect(texts.filter((t) => t.includes('R$'))).toEqual([]);
  });

  test('a lista mostra a vista do quarto, igual ao card', async ({ page }) => {
    await page.goto(url({ view: 'list', room: 'C-201' }));
    const detail = card(page).locator('.r3d-room__facts div').filter({ hasText: /^Vista/ }).locator('dd');
    const view = await detail.innerText();
    expect(view).toBe('Vista mata');
    expect((await page.getByTestId('list-room-C-201').textContent()) ?? '').toContain(view);
  });

  test('3D: quarto em comparação tem o selo numerado, não só cor', async ({ page }, info) => {
    test.skip(isNoWebgl(info.project.name), 'sem WebGL não há cena');
    await page.goto(url({ view: '3d', building: 'c', floor: 'c-f3', compare: ids('C-303') }));
    await waitForMark(page, MARKS.sceneReady, 30_000);
    const label = page.getByTestId('scene-room-C-303');
    await expect(label).toHaveAttribute('data-state', 'compared');
    expect(await label.textContent()).toMatch(/(^|\s)1(\s|·|$)/);
  });

  test('card com datas, enquanto o preço carrega, não pede para escolher datas', async ({ page }) => {
    await engine(page, 'delay');
    await page.goto(roomUrl());
    await expect(card(page).locator('.r3d-room__facts')).toBeVisible();
    expect(await flat(card(page))).not.toContain('Escolha as datas');
  });

  test('celular sem datas: o toque na planta abre o card, e recarregar mostra o mesmo', async ({ page }) => {
    test.skip(isLg(page), 'no desktop o painel abre com a seleção');
    await page.goto(`/${SLUG}?view=plan&floor=a-f1`);
    await expectPlanInteractive(page);
    await page.getByTestId('room-A-103').click();
    await expect(card(page)).toContainText('Escolha as datas');
    await expect(card(page).getByRole('button', { name: 'Reservar este quarto' })).toHaveCount(0);
    await page.reload();
    await expect(card(page)).toContainText('Escolha as datas');
  });

  test('grupo que não cabe no quarto não é chamado de esgotado', async ({ page }) => {
    await page.goto(resortUrl(DS02, { view: 'plan', room: 'C-303', floor: 'c-f3' }));
    await expect(card(page)).toContainText('Não acomoda esse grupo');
    expect(await flat(card(page))).not.toContain('Esgotado');
  });

  test('fechar o painel do desktop devolve o foco ao quarto', async ({ page }) => {
    test.skip(!isLg(page), 'o painel só existe no desktop');
    await page.goto(url({ view: 'plan', floor: 'a-f4' }));
    await expectPlanInteractive(page);
    const tile = page.getByTestId('room-A-403');
    await tile.click();
    await card(page).getByRole('button', { name: 'Fechar' }).click();
    await expect(card(page)).toHaveCount(0);
    await expect(tile).toBeFocused();
  });
});

/** Defeitos abertos (docs/qa/S3.md). Remover o `test.fail` junto com a correção. */
test.describe('S3 · defeitos abertos', () => {
  test('lista por teclado: o controle focado não fica escondido atrás das barras fixas', async ({ page }) => {
    await page.goto(url({ view: 'list', compare: ids('C-303', 'A-403', 'A-408') }));
    const category = await showRooms(page, 'standard-jardim');
    await expect(page.getByTestId('compare-tray')).toContainText('3 de 3 quartos');
    await category.getByRole('button', { name: 'Ocultar quartos' }).focus();
    const hidden = [...(await hiddenOnFocus(page, 'Tab', 30)), ...(await hiddenOnFocus(page, 'Shift+Tab', 30))];
    expect(hidden).toEqual([]);
  });

  test('celular sem datas: fechar o card devolve o foco ao quarto da planta', async ({ page }) => {
    test.skip(isLg(page), 'no desktop o card é painel');
    await page.goto(`/${SLUG}?view=plan&floor=a-f1`);
    await expectPlanInteractive(page);
    const tile = page.getByTestId('room-A-103');
    await tile.click();
    await expect(card(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(card(page)).toHaveCount(0);
    await expect(tile).toBeFocused();
  });

  test('celular com a bandeja cheia: o último "Ver quartos" não fica preso sob as barras', async ({ page }) => {
    test.skip(isLg(page), 'no desktop a bandeja não cobre o fim da página');
    await page.goto(url({ view: 'list', compare: ids('C-303', 'A-403', 'A-408') }));
    await expect(page.getByTestId('compare-tray')).toContainText('3 de 3 quartos');
    const last = page.locator('.r3d-list button[aria-expanded]').last();
    await expect(last).toBeVisible();
    await last.click({ timeout: 5_000 });
    await expect(last).toHaveAttribute('aria-expanded', 'true');
  });

  test('desktop 1024 px: o painel do quarto não esconde o foco sem saída pelo Esc', async ({ page }) => {
    test.skip(!isLg(page), 'o painel só existe no desktop');
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.goto(url({ view: 'list' }));
    const category = await showRooms(page, 'standard-jardim');
    await category.getByRole('button', { name: /^Detalhes/ }).first().press('Enter');
    await expect(card(page).locator('.r3d-room__facts')).toBeVisible();
    if ((await hiddenOnFocus(page, 'Shift+Tab', 1)).length) {
      await page.keyboard.press('Escape');
      await expect(card(page)).toHaveCount(0);
    }
  });

  test('painel do quarto: o rodapé "Reservar" não esconde o botão focado', async ({ page }) => {
    test.skip(!isLg(page), 'o painel só existe no desktop');
    test.fail(true, 'S3-QA-D18: o rodapé colado do painel cobre "Comparar" e "Ver na planta" no foco (WCAG 2.4.11)');
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(url({ view: 'list', room: 'C-303' }));
    await expect(card(page).locator('.r3d-room__facts')).toBeVisible();
    const compare = card(page).locator('.r3d-room__actions button').first();
    // A altura da janela vem do layout (muda com a fonte): o botão termina na borda de baixo do painel.
    const box = (await compare.boundingBox())!;
    await page.setViewportSize({ width: 1280, height: Math.ceil(box.y + box.height) });
    await card(page).getByRole('radio').last().focus();
    await page.keyboard.press('Tab');
    await expect(compare).toBeFocused();
    const visible = await compare.evaluate((el) => {
      const b = el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2));
    });
    expect(visible, 'o botão focado aparece acima do rodapé').toBe(true);
  });

  test('comparação só com quartos esgotados diz que estão esgotados', async ({ page }) => {
    test.fail(true, 'S3-QA-D13: sem linha de preço, a comparação não diz o motivo');
    await page.goto(url({ view: 'plan', compare: ids('A-103', 'A-104') }));
    await page.getByTestId('compare-tray').getByRole('button', { name: 'Comparar agora' }).click();
    const view = page.getByTestId('compare-view');
    await expect(view.locator('tr[data-row="area"] td').first()).toContainText('m²');
    await expect(view).toContainText('Esgotado');
  });
});
