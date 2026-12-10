import { type Page, expect } from '@playwright/test';

/** Quartos do seed usados na S3 (UUID v5 estável). Em DS-01: A-403, A-408, C-303 e C-304 livres; A-103, A-104 e C-201 ocupados. */
export const ROOMS = {
  'A-103': '15de9aaf-a2eb-5acc-92dc-f9eb538ca439',
  'A-104': '2a084705-7a6d-519e-84e5-7b3655d29e9f',
  'A-403': 'f0ccf06a-e188-576d-b56d-f4100568f515',
  'A-408': '93e3b69d-2d2d-5b78-b461-8409dcbd92e7',
  'C-201': 'd282c075-d73c-5d72-9d31-b73bfd65e1bf',
  'C-303': 'd2dbe96a-4f88-585c-a0d6-65244cee1b95',
  'C-304': 'f0ca79fc-3527-5fc5-831b-f188efe85d1b',
} as const;

export interface Offer {
  boardType: string;
  nightlyFrom: { amount: number };
  total: { amount: number };
}

interface Seen {
  availability?: { nights: number; categories: { categoryId: string; offers: Offer[] }[] };
  rooms: Record<string, { categoryId: string; areaM2: number; walkingMinutes: Record<string, number> }>;
}

/** Guarda na página o que o C3 respondeu, para o esperado vir do contrato e não de um número copiado. */
export async function captureApi(page: Page) {
  await page.addInitScript(() => {
    const real = window.fetch.bind(window);
    const seen: { availability?: unknown; rooms: Record<string, unknown> } = { rooms: {} };
    (window as unknown as { __seen: typeof seen }).__seen = seen;
    window.fetch = async (input, init) => {
      const url = input instanceof Request ? input.url : String(input);
      const res = await real(input, init);
      const room = url.match(/\/rooms\/([0-9a-f-]{36})$/)?.[1];
      if (res.ok && url.endsWith('/availability-search')) seen.availability = await res.clone().json();
      if (res.ok && room) seen.rooms[room] = await res.clone().json();
      return res;
    };
  });
}

export async function apiRoom(page: Page, roomId: string) {
  await page.waitForFunction((id) => !!(window as unknown as { __seen: Seen }).__seen.rooms[id], roomId);
  return page.evaluate((id) => (window as unknown as { __seen: Seen }).__seen.rooms[id]!, roomId);
}

export async function apiOffers(page: Page, roomId: string) {
  const { categoryId } = await apiRoom(page, roomId);
  await page.waitForFunction(() => !!(window as unknown as { __seen: Seen }).__seen.availability);
  return page.evaluate((id) => (window as unknown as { __seen: Seen }).__seen.availability!.categories.find((c) => c.categoryId === id)!.offers, categoryId);
}

/**
 * Simula um resort com material entregue: três "fotos" (a terceira quebrada) e `tourUrl` no detalhe do
 * quarto. O seed só tem placeholder, então o tour não aparece sem isto.
 */
export async function withTourMedia(page: Page) {
  await page.addInitScript(() => {
    const real = window.fetch.bind(window);
    const svg = (fill: string) =>
      `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800"><rect width="1200" height="800" fill="${fill}"/></svg>`)}`;
    window.fetch = async (input, init) => {
      const url = input instanceof Request ? input.url : String(input);
      const res = await real(input, init);
      if (!/\/rooms\/[0-9a-f-]{36}$/.test(url) || !res.ok) return res;
      const body = await res.json();
      body.photos = [
        { url: svg('#9cc'), alt: 'Cama de casal (teste)' },
        { url: svg('#cc9'), alt: 'Varanda (teste)' },
        { url: 'data:image/png;base64,AAAA', alt: 'Banheiro (teste)' },
      ];
      body.tourUrl = 'https://tour.example.test/360';
      return new Response(JSON.stringify(body), { status: 200, headers: res.headers });
    };
  });
}

/** "R$ 2.519": o app mostra reais sem centavos. */
export const brl = (cents: number) => `R$ ${Math.round(cents / 100).toLocaleString('pt-BR')}`;

/** Texto visível com espaços (inclusive o NBSP do Intl) normalizados. */
export async function flat(locator: { innerText: () => Promise<string> }) {
  return (await locator.innerText()).replace(/\s+/g, ' ').trim();
}

export async function expectNoHorizontalScroll(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 'rolagem horizontal da página').toBeLessThanOrEqual(0);
}

/** Alvos clicáveis menores que 44 px dentro de um container (rádio e checkbox contam pelo rótulo). */
export async function smallTargets(page: Page, selector: string) {
  return page.locator(selector).evaluateAll((roots) =>
    roots.flatMap((root) =>
      [...root.querySelectorAll<HTMLElement>('button, select, a[href], label:has(input)')]
        .map((el) => ({ el, r: el.getBoundingClientRect() }))
        .filter(({ r }) => r.width > 0 && (r.height < 43.5 || r.width < 43.5))
        .map(({ el, r }) => `${el.textContent?.trim() || el.getAttribute('aria-label')} ${Math.round(r.width)}x${Math.round(r.height)}`),
    ),
  );
}

/**
 * Percorre a página com a tecla e devolve os controles da lista que receberam o foco 100% cobertos por
 * outro elemento, como uma barra fixa (WCAG 2.4.11).
 */
export async function hiddenOnFocus(page: Page, key: 'Tab' | 'Shift+Tab', presses: number): Promise<string[]> {
  const hidden: string[] = [];
  for (let i = 0; i < presses; i++) {
    await page.keyboard.press(key);
    const name = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement;
      if (!el.closest('.r3d-list')) return null;
      const b = el.getBoundingClientRect();
      const visible = [0, 1, 2, 3, 4].some((ix) =>
        [0, 1, 2].some((iy) => {
          const hit = document.elementFromPoint(b.left + 1 + ((b.width - 2) * ix) / 4, b.top + 1 + ((b.height - 2) * iy) / 2);
          return !!hit && el.contains(hit);
        }),
      );
      return visible ? null : (el.getAttribute('aria-label') ?? el.textContent ?? el.tagName);
    });
    if (name) hidden.push(`${key}: ${name}`);
  }
  return hidden;
}
