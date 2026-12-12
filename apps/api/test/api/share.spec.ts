import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { renderSharePage } from '../../src/modules/catalog/adapters/in/http/share-page.js';
import { seed } from '../../src/seed/index.js';
import { startTestApp, type TestApp } from '../helpers/app.js';
import { createContractsAjv, responseValidator } from '../helpers/contracts.js';

const ajv = createContractsAjv();
const demo = seed.resorts.find((r) => r.slug === 'resort-demo')!;
const teste = seed.resorts.find((r) => r.slug === 'resort-teste')!;
const nameOf = (resort: typeof demo, number: string) =>
  resort.categories.find((c) => c.id === resort.rooms.find((r) => r.number === number)!.categoryId)!.name['pt-BR'];

let t: TestApp;
let withOrigin: TestApp;
beforeAll(async () => {
  t = await startTestApp();
  withOrigin = await startTestApp({ APP_PUBLIC_URL: 'https://reservas.resort.example/' });
});
afterAll(async () => {
  await t.app.close();
  await withOrigin.app.close();
});

const share = (path: string, headers: Record<string, string> = {}, app = t) => request(app.server).get(`/v1/resorts/${path}`).set(headers);
const meta = (html: string, property: string) => new RegExp(`<meta (?:property|name)="${property}" content="([^"]*)"`).exec(html)?.[1];

describe('GET /v1/resorts/{slug}/share', () => {
  it('answers HTML with Open Graph tags for the resort, as documented in C3', async () => {
    const res = await share('resort-demo/share');
    expect(res.status).toBe(200);
    const validate = responseValidator(ajv, 'get', '/v1/resorts/{slug}/share', 200, 'text/html');
    expect(validate(res.text)).toBe(true);
    expect(res.headers['content-type']).toBe('text/html; charset=utf-8');
    expect(res.headers['content-language']).toBe('pt-BR');
    expect(res.headers['cache-control']).toBe('public, max-age=300');
    expect(res.headers['content-security-policy']).toContain("default-src 'none'");
    expect(meta(res.text, 'og:title')).toBe(demo.name);
    expect(meta(res.text, 'og:type')).toBe('website');
    expect(meta(res.text, 'og:locale')).toBe('pt_BR');
    expect(meta(res.text, 'og:description')).toContain(demo.location.city);
    expect(meta(res.text, 'og:url')).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/resort-demo$/);
    expect(res.text).toContain('http-equiv="refresh"');
    expect(res.text).not.toMatch(/<script|<img|<link rel="stylesheet"/i);
  });

  it('names the room and carries the stay to the app, in the language asked', async () => {
    const res = await share('resort-demo/share?room=A-101&checkIn=2027-01-10&checkOut=2027-01-14&adults=2&childrenAges=4,9&lang=en');
    expect(res.headers['content-language']).toBe('en');
    expect(meta(res.text, 'og:title')).toBe(`${demo.name} · Room A-101 · ${demo.categories.find((c) => c.id === demo.rooms.find((r) => r.number === 'A-101')!.categoryId)!.name.en ?? nameOf(demo, 'A-101')}`);
    const og = new URL(meta(res.text, 'og:url')!.replace(/&amp;/g, '&'));
    expect(og.pathname).toBe('/resort-demo');
    expect(Object.fromEntries(og.searchParams)).toEqual({ room: 'A-101' });
    expect(res.text).toMatch(/<link rel="canonical" href="[^"?]*\/resort-demo\?room=A-101">/);
    // Only the redirect (meta refresh + link) carries the search.
    const refresh = /http-equiv="refresh" content="0; url=([^"]*)"/.exec(res.text)![1]!.replace(/&amp;/g, '&');
    expect(Object.fromEntries(new URL(refresh).searchParams)).toEqual({ checkIn: '2027-01-10', checkOut: '2027-01-14', adults: '2', childrenAges: '4,9', room: 'A-101', lang: 'en' });
    expect(res.text).toContain(`<a href="${refresh.replace(/&/g, '&amp;')}">`);
    const outsideRedirect = res.text.replace(/<meta http-equiv="refresh"[^>]*>|<a href="[^"]*">/g, '');
    expect(outsideRedirect).not.toMatch(/checkIn|checkOut|childrenAges|2027-01/);
    expect(res.text).not.toContain('og:image');
  });

  it('uses Accept-Language when there is no lang, and APP_PUBLIC_URL when configured', async () => {
    const res = await share('resort-demo/share?room=A-101', { 'Accept-Language': 'es' }, withOrigin);
    expect(res.headers['content-language']).toBe('es');
    expect(meta(res.text, 'og:url')).toBe('https://reservas.resort.example/resort-demo?room=A-101');
    expect(meta(res.text, 'og:title')).toContain('Habitación A-101');
  });

  it('drops anything else in the query and escapes hostile input (no PII, no injection)', async () => {
    const evil = '"><script>alert(1)</script>';
    const res = await share(`resort-demo/share?room=${encodeURIComponent(evil)}&checkIn=${encodeURIComponent(evil)}&checkOut=2027-01-14&adults=99&name=Maria&email=a@b.co&cpf=123&lang=${encodeURIComponent(evil)}&utm=${encodeURIComponent(evil)}`);
    expect(res.status).toBe(200);
    expect(res.text).not.toContain('<script');
    expect(res.text).not.toContain('Maria');
    expect(res.text).not.toContain('a@b.co');
    expect(meta(res.text, 'og:url')).toMatch(/\/resort-demo$/);
    expect(meta(res.text, 'og:title')).toBe(demo.name);
  });

  it('escapes every dynamic text (renderSharePage)', () => {
    const html = renderSharePage(
      { slug: 'x', language: 'en', resortName: `<b>"Evil" & 'Co'</b>`, location: { city: '<i>c</i>', state: 'S"', country: 'BR' }, room: { number: 'A-1', categoryName: '</title><script>1</script>' } },
      'https://a.test/x?q="1"',
      'https://a.test/x?y=1&z="2"',
    );
    expect(html).not.toMatch(/<script|<b>|<i>|<\/title><script/);
    expect(html).toContain('&lt;b&gt;&quot;Evil&quot; &amp; &#39;Co&#39;&lt;/b&gt;');
    expect(html).toContain('y=1&amp;z=&quot;2&quot;');
    expect(html).toContain('q=&quot;1&quot;');
  });

  it('tenant isolation: a room number only counts in its own resort', async () => {
    // A-101 exists in both resorts with different categories; each card shows its own.
    const a = await share('resort-demo/share?room=A-101');
    const b = await share('resort-teste/share?room=A-101');
    expect(meta(a.text, 'og:title')).toContain(nameOf(demo, 'A-101'));
    expect(meta(b.text, 'og:title')).toContain(nameOf(teste, 'A-101'));
    expect(meta(b.text, 'og:title')).not.toContain(nameOf(demo, 'A-101'));
    // A room that exists only in resort-demo is not revealed through resort-teste: plain resort card.
    const only = demo.rooms.find((r) => !teste.rooms.some((x) => x.number === r.number))!;
    const c = await share(`resort-teste/share?room=${only.number}`);
    expect(c.status).toBe(200);
    expect(meta(c.text, 'og:title')).toBe(teste.name);
    expect(c.text).not.toContain(demo.name);
    expect(c.text).not.toContain(demo.id);
    expect(meta(c.text, 'og:url')).toMatch(/\/resort-teste/);
  });

  it('404 Problem Details for an unknown resort, without echoing it as HTML', async () => {
    const res = await share('nao-existe/share?room=A-101');
    expect(res.status).toBe(404);
    expect(res.headers['content-type']).toContain('application/problem+json');
    const validate = responseValidator(ajv, 'get', '/v1/resorts/{slug}/share', 404, 'application/problem+json');
    expect(validate(res.body)).toBe(true);
  });

  it('does not write the query to the logs', async () => {
    t.logs.length = 0;
    await share('resort-demo/share?room=A-101&checkIn=2027-01-10&checkOut=2027-01-14');
    const log = t.logs.join('\n');
    expect(log).not.toContain('2027-01-10');
    expect(log).toContain('/v1/resorts/:slug/share');
  });
});
