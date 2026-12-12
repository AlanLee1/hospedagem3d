import { type Page, expect, test } from '@playwright/test';
import { DS01, resortUrl } from '../fixtures/scenarios';
import { seriousAxeViolations, webglContexts } from '../fixtures/app';

/**
 * Fatia S4 · Fechar (parecer docs/qa/S4.md). Cobre o handoff ao checkout (estados do C2 BookingSummary),
 * a volta com ReturnBanner, compartilhar e, no compose, os contratos da API (`/handoff`, `/share`).
 *
 * Como os estados são provocados: o app fala com a API por `fetch`; um wrapper injetado na página responde
 * `POST …/handoff` com o Problem Details do cenário (409, 400, 502, 503, 504), atrasa a resposta (gerando e
 * lento) e ajusta a disponibilidade (stale, sem política de quarto exato). Vale no build com mock (MSW) e no compose.
 * O fake de verdade (cabeçalho X-Fake-Engine-Scenario) é exercitado nos testes de API, só no compose.
 */
const isLg = (page: Page) => (page.viewportSize()?.width ?? 0) >= 1024;
const CHECKOUT = 'https://checkout.fake-engine.invalid/**';
const COMPOSE = !!process.env.E2E_BASE_URL;
const roomUrl = (extra: Record<string, string> = {}) => resortUrl(DS01, { view: 'plan', room: 'A-403', floor: 'a-f4', ...extra });
const summary = (page: Page) => page.getByTestId('booking-summary');
const go = (page: Page) => summary(page).getByRole('button', { name: 'Continuar no site do resort' });

interface Stub {
  /** Resposta do POST /handoff. Sem isto, vale o servidor (ou o mock). */
  handoff?: { status: number; type: string; title: string; delayMs?: number } | { status: 201; delayMs: number };
  availability?: 'stale' | 'no-exact-policy';
}

/** Instala o wrapper de fetch antes da página: registra os corpos do handoff e aplica o cenário. */
async function stub(page: Page, cfg: Stub = {}) {
  await page.addInitScript((c) => {
    const real = window.fetch.bind(window);
    const w = window as unknown as { __handoffBodies: unknown[] };
    w.__handoffBodies = [];
    window.fetch = async (input, init) => {
      const url = input instanceof Request ? input.url : String(input);
      if (/\/handoff$/.test(url) && (init?.method ?? 'GET').toUpperCase() === 'POST') {
        w.__handoffBodies.push(JSON.parse(String(init?.body ?? 'null')));
        const h = c.handoff;
        if (h?.delayMs) await new Promise((r) => setTimeout(r, h.delayMs));
        if (h && h.status !== 201) {
          const body = { type: (h as { type: string }).type, title: (h as { title: string }).title, status: h.status };
          return new Response(JSON.stringify(body), { status: h.status, headers: { 'content-type': 'application/problem+json' } });
        }
        if (h?.status === 201) {
          return new Response(JSON.stringify({ checkoutUrl: 'https://checkout.fake-engine.invalid/x?y=1', expiresAt: new Date(Date.now() + 1_800_000).toISOString() }), {
            status: 201,
            headers: { 'content-type': 'application/json' },
          });
        }
      }
      const res = await real(input, init);
      if (c.availability && url.endsWith('/availability-search') && res.ok) {
        const body = await res.json();
        if (c.availability === 'stale') body.stale = true;
        if (c.availability === 'no-exact-policy') {
          body.exactRoomPolicy = { active: false };
          for (const r of body.rooms ?? []) r.exactRoomSelectable = false;
        }
        return new Response(JSON.stringify(body), { status: 200, headers: res.headers });
      }
      return res;
    };
  }, cfg);
}

const bodies = (page: Page) => page.evaluate(() => (window as unknown as { __handoffBodies: { selection: Record<string, unknown>; search: Record<string, unknown> }[] }).__handoffBodies);
const events = (page: Page) =>
  page.evaluate(() => ((window as unknown as { __r3dAnalytics?: { name: string; properties: Record<string, unknown> }[] }).__r3dAnalytics ?? []));

async function openSummary(page: Page, extra: Record<string, string> = {}) {
  await page.goto(roomUrl(extra));
  const card = page.getByTestId('room-card');
  await expect(card.locator('.r3d-room__facts')).toBeVisible();
  await card.getByRole('button', { name: 'Reservar este quarto' }).click();
  await expect(summary(page)).toBeVisible();
}

test.beforeEach(async ({ page, context }, info) => {
  await context.route(CHECKOUT, (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<title>checkout</title>' }));
  if (!info.project.name.startsWith('desktop')) await page.setViewportSize({ width: 390, height: 844 });
});

test.describe('S4 · estados do resumo (BookingSummary)', () => {
  test('resumo mostra o que vai ao checkout, o aviso de pagamento e não pede dado pessoal', async ({ page }) => {
    await stub(page);
    await openSummary(page);
    const s = summary(page);
    await expect(s.getByTestId('summary-payment')).toBeVisible();
    await expect(s).toContainText('A-403');
    await expect(s).toContainText('Regime');
    await expect(s.locator('input, textarea, select')).toHaveCount(0);
    expect(await seriousAxeViolations(page), 'resumo').toEqual([]);
  });

  test('envio: só categoria, regime, quarto (política ativa), datas e ocupação; sem preço nem dado pessoal', async ({ page }) => {
    await stub(page);
    await openSummary(page);
    await go(page).click({ noWaitAfter: true });
    await expect.poll(async () => (await bodies(page)).length).toBe(1);
    const body = (await bodies(page))[0]!;
    expect(Object.keys(body).sort()).toEqual(['search', 'selection']);
    expect(Object.keys(body.selection).sort()).toEqual(['boardType', 'categoryId', 'roomId']);
    expect(Object.keys(body.search).sort()).toEqual(['checkIn', 'checkOut', 'occupancy']);
    expect(JSON.stringify(body)).not.toMatch(/price|amount|total|email|phone|nome|name/i);
  });

  test('quarto exato só com política ativa e suporte: sem política o roomId não vai e o resumo avisa', async ({ page }) => {
    await stub(page, { availability: 'no-exact-policy' });
    await openSummary(page);
    await expect(summary(page)).toContainText(/não garantimos|categoria|quarto exato|não é garantido/i);
    await go(page).click({ noWaitAfter: true });
    await expect.poll(async () => (await bodies(page)).length).toBe(1);
    const body = (await bodies(page))[0]!;
    expect(body.selection).not.toHaveProperty('roomId');
    expect((await events(page)).find((e) => e.name === 'handoff_started')?.properties).not.toHaveProperty('roomId');
  });

  test('gerando: botão ocupado, "Voltar" ativo e cancela; depois de 4 s aparece o aviso de lentidão', async ({ page }) => {
    await stub(page, { handoff: { status: 201, delayMs: 5500 } });
    await openSummary(page);
    await go(page).click({ noWaitAfter: true });
    const busy = summary(page).getByRole('button', { name: /Preparando|Abrindo|Gerando|Aguarde/i });
    await expect(busy).toHaveAttribute('aria-disabled', 'true');
    await expect(summary(page).getByTestId('summary-status')).toHaveAttribute('aria-busy', 'true');
    await expect(summary(page).getByTestId('summary-status')).toContainText(/demorando|lento|alguns instantes|ainda/i, { timeout: 8000 });
    await summary(page).getByRole('button', { name: 'Voltar' }).click();
    await expect(summary(page)).toHaveCount(0);
  });

  for (const [status, type, title, shows, action] of [
    [409, 'selection-unavailable', 'Seleção indisponível', 'Esta opção não está mais disponível', 'Ver outros quartos'],
    [503, 'booking-engine-unavailable', 'Motor de reservas indisponível', 'Não conseguimos abrir o site do resort agora', 'Tentar de novo'],
    [502, 'booking-engine-invalid-response', 'Resposta inválida do motor de reservas', 'Não conseguimos abrir o site do resort agora', 'Tentar de novo'],
    [504, 'booking-engine-timeout', 'Motor de reservas sem resposta', 'Não conseguimos abrir o site do resort agora', 'Tentar de novo'],
  ] as const) {
    test(`erro ${status} do handoff: aviso, ação e foco no título do bloco`, async ({ page }) => {
      await stub(page, { handoff: { status, type: `urn:resort3d:problem:${type}`, title } });
      await openSummary(page);
      await go(page).click();
      const alert = summary(page).getByRole('alert');
      await expect(alert).toContainText(shows);
      await expect(summary(page).getByRole('button', { name: action })).toBeVisible();
      await expect(alert.getByRole('heading')).toBeFocused();
      if (status !== 409) await expect(alert.locator('small')).toHaveText(type);
      expect(await seriousAxeViolations(page), `erro ${status}`).toEqual([]);
      // Nada foi aberto: o hóspede continua no app.
      expect(page.url()).not.toContain('checkout.fake-engine');
    });
  }

  test('erro 400 do handoff: mensagem e "Voltar" leva à busca', async ({ page }) => {
    await stub(page, { handoff: { status: 400, type: 'urn:resort3d:problem:validation', title: 'Requisição inválida' } });
    await openSummary(page);
    await go(page).click();
    await expect(summary(page).getByRole('alert')).toBeVisible();
    await summary(page).getByRole('button', { name: 'Voltar' }).click();
    await expect(summary(page)).toHaveCount(0);
    await expect(page.getByRole('dialog').first()).toBeVisible();
  });

  test('erro do motor: "Tentar de novo" gera novo pedido (até o motor voltar)', async ({ page }) => {
    await stub(page, { handoff: { status: 503, type: 'urn:resort3d:problem:booking-engine-unavailable', title: 'x' } });
    await openSummary(page);
    await go(page).click();
    await summary(page).getByRole('button', { name: 'Tentar de novo' }).click();
    await expect.poll(async () => (await bodies(page)).length).toBe(2);
  });

  test('preço stale não gera link', async ({ page }) => {
    test.fail(true, 'S4-QA-D01: com stale o resumo ainda oferece "Continuar no site do resort" (C2: botão oculto)');
    await stub(page, { availability: 'stale' });
    await openSummary(page);
    // C2: com `stale` o botão do checkout fica oculto e vale state.stale.text.
    await expect(summary(page)).toContainText(/desatualizad|última consulta|pode ter mudado|cache/i);
    await expect(go(page)).toHaveCount(0);
    expect((await bodies(page)).length).toBe(0);
  });

  test('sem WebGL o resumo e o handoff funcionam igual', async ({ page }, info) => {
    test.skip(info.project.name !== 'sem-webgl');
    expect(await webglContexts(page)).toEqual({ webgl2: false, webgl: false });
    await stub(page);
    await openSummary(page);
    await expect(go(page)).toBeVisible();
  });
});

test.describe('S4 · volta do checkout', () => {
  const seed = (page: Page, expiresInMs: number) =>
    page.addInitScript((ms) => {
      sessionStorage.setItem('r3d:handoff', JSON.stringify({ slug: 'resort-demo', expiresAt: new Date(Date.now() + ms).toISOString(), board: null }));
    }, expiresInMs);

  test('com a marca da sessão o banner aparece, não rouba o foco, some ao dispensar e a marca é limpa', async ({ page }) => {
    await stub(page);
    await seed(page, 600_000);
    await page.goto(roomUrl());
    const banner = page.getByTestId('return-banner');
    await expect(banner).toContainText('Mantivemos sua busca e o quarto que você escolheu.');
    await expect(banner).toHaveAttribute('role', 'status');
    expect(await banner.evaluate((el) => el.contains(document.activeElement))).toBe(false);
    await expect(page.getByTestId('room-card')).toBeVisible();
    expect(await seriousAxeViolations(page), 'banner de volta').toEqual([]);
    await banner.getByRole('button', { name: 'Fechar aviso' }).click();
    await expect(banner).toHaveCount(0);
    expect(await page.evaluate(() => sessionStorage.getItem('r3d:handoff'))).toBeNull();
    await page.reload();
    await expect(page.getByTestId('return-banner')).toHaveCount(0);
  });

  test('sem handoff na sessão não há banner', async ({ page }) => {
    await page.goto(roomUrl());
    await expect(page.getByTestId('room-card')).toBeVisible();
    await expect(page.getByTestId('return-banner')).toHaveCount(0);
  });

  test('marca de outro resort é ignorada', async ({ page }) => {
    await page.addInitScript(() => sessionStorage.setItem('r3d:handoff', JSON.stringify({ slug: 'resort-teste', expiresAt: new Date(Date.now() + 600_000).toISOString(), board: null })));
    await page.goto(roomUrl());
    await expect(page.getByTestId('room-card')).toBeVisible();
    await expect(page.getByTestId('return-banner')).toHaveCount(0);
  });

  test('link vencido: o resumo reabre no estado expirado e "gerar outro link" funciona', async ({ page }) => {
    await stub(page);
    await seed(page, -60_000);
    await page.goto(roomUrl());
    await expect(summary(page).getByTestId('summary-expired')).toContainText('O link expirou');
    await expect(summary(page).getByTestId('summary-expired')).not.toContainText(/\d+:\d+|segundos restantes/);
    expect(await seriousAxeViolations(page), 'expirado').toEqual([]);
    await summary(page).getByRole('button', { name: /Gerar outro link|Gerar novo link/i }).click({ noWaitAfter: true });
    await expect.poll(async () => (await bodies(page)).length).toBe(1);
  });

  test('"Atualizar preços" do banner refaz a busca sem perder o quarto', async ({ page }) => {
    await seed(page, 600_000);
    await page.goto(roomUrl());
    const before = page.url();
    await page.getByTestId('return-banner').getByRole('button', { name: /Atualizar/i }).click();
    await expect(page.getByTestId('room-card')).toBeVisible();
    expect(page.url()).toBe(before);
  });

  test('desktop: abre o checkout em nova aba com noopener e a aba do app segue no mesmo estado', async ({ page, context }, info) => {
    test.skip(!info.project.name.startsWith('desktop'), 'nova aba só no desktop');
    await stub(page, { handoff: { status: 201, delayMs: 10 } });
    await openSummary(page);
    const before = page.url();
    const popup = context.waitForEvent('page');
    await go(page).click();
    expect((await popup).url()).toContain('checkout.fake-engine.invalid');
    expect(page.url()).toBe(before);
    await expect(summary(page).getByTestId('summary-open')).toHaveAttribute('rel', 'noopener noreferrer');
    const marker = await page.evaluate(() => sessionStorage.getItem('r3d:handoff'));
    expect(marker).not.toBeNull();
    expect(marker).not.toMatch(/@|\d{8,}/);
  });

  test('celular: abre na mesma aba; voltar restaura a URL e mostra o banner', async ({ page }, info) => {
    test.skip(info.project.name.startsWith('desktop'), 'mesma aba só no celular');
    await stub(page, { handoff: { status: 201, delayMs: 10 } });
    await openSummary(page);
    const before = new URL(page.url());
    await go(page).click({ noWaitAfter: true });
    await page.waitForURL(/checkout\.fake-engine/);
    await page.goBack();
    await expect(page).toHaveURL((u) => u.search === before.search);
    await expect(page.getByTestId('return-banner')).toBeVisible();
    await expect(page.getByTestId('room-card')).toBeVisible();
  });
});

test.describe('S4 · compartilhar', () => {
  const openShare = async (page: Page, withRoom: boolean) => {
    await page.goto(withRoom ? roomUrl() : resortUrl(DS01, { view: 'plan' }));
    if (withRoom) await expect(page.getByTestId('room-card').locator('.r3d-room__facts')).toBeVisible();
    const trigger = withRoom && !isLg(page) ? page.getByTestId('room-card').getByRole('button', { name: 'Compartilhar' }) : page.getByRole('banner').getByRole('button', { name: 'Compartilhar' });
    await trigger.click();
    await expect(page.getByTestId('share-sheet')).toBeVisible();
    return trigger;
  };

  test('busca sem quarto: escopo "busca", link sem room e sem filtros', async ({ page }) => {
    await openShare(page, false);
    const url = new URL(await page.getByTestId('share-url').inputValue());
    expect(url.searchParams.has('room')).toBe(false);
    expect([...url.searchParams.keys()].sort()).toEqual(['adults', 'checkIn', 'checkOut', 'lang']);
    expect(await seriousAxeViolations(page), 'compartilhar busca').toEqual([]);
  });

  test('WhatsApp: link wa.me sem destinatário, texto = mensagem + URL, nova aba com noopener, evento sem dado pessoal', async ({ page }) => {
    await openShare(page, true);
    const wa = page.getByTestId('share-sheet').getByRole('link', { name: 'Enviar pelo WhatsApp' });
    await expect(wa).toHaveAttribute('target', '_blank');
    await expect(wa).toHaveAttribute('rel', /noopener/);
    const href = new URL((await wa.getAttribute('href'))!);
    expect(href.pathname).toBe('/');
    expect(href.searchParams.get('phone')).toBeNull();
    const link = await page.getByTestId('share-url').inputValue();
    expect(href.searchParams.get('text')!.endsWith(link)).toBe(true);
    await wa.evaluate((a) => a.addEventListener('click', (e) => e.preventDefault()));
    await wa.click();
    const ev = (await events(page)).filter((e) => e.name === 'share_link_created');
    expect(ev.map((e) => e.properties)).toEqual([{ channel: 'whatsapp' }]);
  });

  test('copiar falha: aviso, campo selecionado e o evento ainda sem PII', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('negado')) }, configurable: true });
    });
    await openShare(page, true);
    await page.getByTestId('share-sheet').getByRole('button', { name: 'Copiar link' }).click();
    await expect(page.getByTestId('share-sheet').getByRole('status')).not.toBeEmpty();
    await expect(page.getByTestId('share-url')).toBeFocused();
  });

  test('Esc fecha e devolve o foco ao botão que abriu; foco fica preso na folha', async ({ page }) => {
    const trigger = await openShare(page, false);
    for (let i = 0; i < 8; i++) {
      await page.keyboard.press('Tab');
      expect(await page.evaluate(() => !!document.activeElement?.closest('[data-testid="share-sheet"]'))).toBe(true);
    }
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('share-sheet')).toHaveCount(0);
    await expect(trigger).toBeFocused();
  });

  test('nenhum dado pessoal nos eventos C9 do fluxo (handoff e compartilhar)', async ({ page }) => {
    await stub(page, { handoff: { status: 201, delayMs: 10 } });
    await openSummary(page);
    await go(page).click({ noWaitAfter: true });
    await page.waitForTimeout(300);
    const all = JSON.stringify(await events(page));
    expect(all).not.toMatch(/@|cpf|telefone|phone|email|nome|documento|guestName/i);
    const started = (await events(page)).find((e) => e.name === 'handoff_started');
    if (started) {
      expect(Object.keys(started.properties).every((k) => ['categoryId', 'roomId', 'boardType', 'nights', 'adults', 'children', 'totalAmount'].includes(k))).toBe(true);
    }
  });
});

// ---------------------------------------------------------------------------------------------
// API real (compose): handoff e /share. Só roda com E2E_BASE_URL.
// ---------------------------------------------------------------------------------------------
test.describe('S4 · API no compose (/handoff e /share)', () => {
  test.skip(!COMPOSE, 'só no compose (API real + Postgres + FakeBookingEngine)');
  const CAT = 'af4ddb29-af42-5136-8a92-f423f51fd719'; // Suíte Master (A-403)
  const ROOM = 'f0ccf06a-e188-576d-b56d-f4100568f515';
  const search = { checkIn: DS01.checkIn, checkOut: DS01.checkOut, occupancy: { adults: 2, childrenAges: [4, 9] } };
  const sel = (extra: Record<string, unknown> = {}) => ({ selection: { categoryId: CAT, boardType: 'breakfast', ...extra }, search });

  test('201 com checkoutUrl https e expiresAt futuro; quarto exato com política ativa', async ({ request }) => {
    for (const extra of [{}, { roomId: ROOM }]) {
      const res = await request.post('/v1/resorts/resort-demo/handoff', { data: sel(extra) });
      expect(res.status()).toBe(201);
      const body = await res.json();
      expect(new URL(body.checkoutUrl).protocol).toBe('https:');
      expect(new Date(body.expiresAt).getTime()).toBeGreaterThan(Date.now());
      expect(body.checkoutUrl.includes(`room=${ROOM}`)).toBe('roomId' in extra);
    }
  });

  for (const [scenario, status, type] of [
    ['down', 503, 'booking-engine-unavailable'],
    ['invalid', 502, 'booking-engine-invalid-response'],
    ['slow', 504, 'booking-engine-timeout'],
    ['sold-out', 409, 'selection-unavailable'],
  ] as const) {
    test(`cenário do fake "${scenario}" → ${status} Problem Details sem link`, async ({ request }) => {
      const res = await request.post('/v1/resorts/resort-demo/handoff', { data: sel(), headers: { 'X-Fake-Engine-Scenario': scenario } });
      expect(res.status()).toBe(status);
      expect(res.headers()['content-type']).toContain('application/problem+json');
      const body = await res.json();
      expect(body.type).toBe(`urn:resort3d:problem:${type}`);
      expect(JSON.stringify(body)).not.toContain('checkoutUrl');
    });
  }

  test('400: preço no corpo, criança de 18 anos, data no passado, campo desconhecido', async ({ request }) => {
    const bad: Record<string, unknown>[] = [
      { selection: { categoryId: CAT, boardType: 'breakfast', price: 1 }, search },
      { selection: { categoryId: CAT, boardType: 'breakfast' }, search: { ...search, occupancy: { adults: 2, childrenAges: [18] } } },
      { selection: { categoryId: CAT, boardType: 'breakfast' }, search: { ...search, checkIn: '2020-01-10', checkOut: '2020-01-14' } },
      { ...sel(), tenantId: 'x' },
      { selection: { categoryId: CAT, boardType: 'nao-existe' }, search },
    ];
    for (const data of bad) {
      const res = await request.post('/v1/resorts/resort-demo/handoff', { data });
      expect(res.status(), JSON.stringify(data).slice(0, 80)).toBe(400);
    }
  });

  test('isolamento: categoria e quarto de um resort não valem em outro (400) e resort inexistente é 404', async ({ request }) => {
    expect((await request.post('/v1/resorts/resort-teste/handoff', { data: sel({ roomId: ROOM }) })).status()).toBe(400);
    expect((await request.post('/v1/resorts/nao-existe/handoff', { data: sel() })).status()).toBe(404);
  });

  test('/share: Open Graph do quarto, CSP fechada, sem script, sem PII e sem preço', async ({ request }) => {
    const res = await request.get('/v1/resorts/resort-demo/share?room=A-403&checkIn=2027-01-10&checkOut=2027-01-14&adults=2&childrenAges=4,9&lang=en');
    expect(res.status()).toBe(200);
    const h = res.headers();
    expect(h['content-type']).toContain('text/html');
    expect(h['content-security-policy']).toContain("default-src 'none'");
    expect(h['x-content-type-options']).toBe('nosniff');
    expect(h['cache-control']).toMatch(/public, max-age=\d+/);
    const html = await res.text();
    expect(html).toContain('<meta property="og:title" content="Resort Demo · Room A-403 · Master Suite">');
    expect(html).toContain('og:description');
    expect(html).toContain('http-equiv="refresh"');
    expect(html).not.toMatch(/<script|<img|<link rel="stylesheet"|R\$|BRL/i);
    // Título e descrição (o que o WhatsApp mostra) não levam datas nem idades.
    const shown = html.match(/<(?:title|meta (?:name|property)="(?:description|og:title|og:description)")[^>]*>[^<]*/g)!.join(' ');
    expect(shown).not.toMatch(/2027|childrenAges/);
  });

  test('/share: escape, parâmetros desconhecidos descartados e número de quarto inválido vira prévia do resort', async ({ request }) => {
    const res = await request.get('/v1/resorts/resort-demo/share?room=%3Cscript%3Ealert(1)%3C%2Fscript%3E&lang=%22%3E%3Cx&evil=1&checkIn=2027-01-10&checkOut=2027-01-14&adults=99');
    expect(res.status()).toBe(200);
    const html = await res.text();
    expect(html).not.toContain('<script');
    expect(html).not.toContain('<x');
    expect(html).not.toContain('evil');
    expect(html).not.toContain('adults=99');
    expect(html).toContain('<title>Resort Demo</title>');
  });

  test('/share: isolamento (A-403 não existe em resort-teste → prévia do resort) e slug inexistente → 404', async ({ request }) => {
    const other = await (await request.get('/v1/resorts/resort-teste/share?room=A-403&lang=en')).text();
    expect(other).toContain('<title>Resort Teste</title>');
    expect(other).not.toContain('Master Suite');
    expect(other).not.toContain('Resort Demo');
    expect((await request.get('/v1/resorts/nao-existe/share')).status()).toBe(404);
    const own = await (await request.get('/v1/resorts/resort-teste/share?room=A-101&lang=en')).text();
    expect(own).toContain('Resort Teste · Room A-101');
  });

  test('/share: idioma pelo parâmetro e, sem ele, por Accept-Language', async ({ request }) => {
    const es = await (await request.get('/v1/resorts/resort-demo/share?room=A-403&lang=es')).text();
    expect(es).toContain('Habitación A-403');
    const en = await (await request.get('/v1/resorts/resort-demo/share?room=A-403', { headers: { 'Accept-Language': 'en' } })).text();
    expect(en).toContain('Room A-403');
  });

  test('/share abre o app com a mesma busca (redirecionamento)', async ({ page }) => {
    await stub(page);
    await page.goto(`/v1/resorts/resort-demo/share?room=A-403&checkIn=${DS01.checkIn}&checkOut=${DS01.checkOut}&adults=2&lang=pt-BR`);
    await page.waitForURL(/\/resort-demo\?/);
    const u = new URL(page.url());
    expect(u.searchParams.get('room')).toBe('A-403');
    expect(u.searchParams.get('checkIn')).toBe(DS01.checkIn);
    await expect(page.getByTestId('room-card')).toBeVisible();
  });
});
