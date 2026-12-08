// Spike 3D (F1): real-browser check of the demo build + load-time measurements.
// Serves dist/ itself (SPA fallback, optional stress GLB) so CDP network throttling applies to every byte.
// Usage: npm run build && npm run measure:spike   (env BROWSER=msedge|chrome, default msedge)
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { modelFromManifest } from '../../../packages/scene/scripts/glb-writer.mjs';

const root = resolve(import.meta.dirname, '..');
const dist = join(root, 'dist');
const outDir = join(root, 'spike-report');
if (!existsSync(join(dist, 'index.html'))) throw new Error('Run `npm run build` first (demo build in dist/).');
mkdirSync(outDir, { recursive: true });

const manifest = JSON.parse(readFileSync(resolve(root, '../../contracts/scene/examples/resort-demo.manifest.json'), 'utf8'));
const STRESS_SEGMENTS = Number(process.env.STRESS_SEGMENTS ?? 400);
const stressGlb = modelFromManifest(manifest, { terrainSegments: STRESS_SEGMENTS });

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.svg': 'image/svg+xml', '.png': 'image/png' };
let stress = false;
// Network shaping happens here, not via CDP: requests that pass through the MSW service worker skip page-level
// CDP throttling. "Fast 4G"-like (Lighthouse mobile): 150 ms RTT, ~9 Mbps down.
let shaping = null;
const SHAPE_4G = { rttMs: 150, bytesPerSec: (9 * 1024 * 1024) / 8 };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function send(res, headers, body) {
  if (shaping) await sleep(shaping.rttMs);
  res.writeHead(200, { ...headers, 'content-length': body.byteLength, 'cache-control': 'no-store' });
  if (!shaping) return res.end(body);
  const chunk = 16 * 1024;
  for (let o = 0; o < body.byteLength; o += chunk) {
    res.write(body.subarray(o, o + chunk));
    await sleep((chunk / shaping.bytesPerSec) * 1000);
  }
  res.end();
}
const server = createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (stress && path.endsWith('.glb') && path.includes('/resort-demo/')) return void send(res, { 'content-type': types['.glb'] }, stressGlb);
  let file = join(dist, path);
  if (!file.startsWith(dist) || !existsSync(file) || statSync(file).isDirectory()) {
    if (extname(path)) return void res.writeHead(404).end();
    file = join(dist, 'index.html');
  }
  void send(res, { 'content-type': types[extname(file)] ?? 'application/octet-stream' }, readFileSync(file));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;

const browserName = process.env.BROWSER ?? 'msedge';
const browser = await chromium.launch({
  ...(browserName === 'chrome' ? { channel: 'chrome' } : { channel: 'msedge' }),
  headless: true,
  args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--use-angle=swiftshader'],
});

const QUERY = 'checkIn=2027-01-10&checkOut=2027-01-14&adults=2&childrenAges=4,9';

async function run(name, { view, throttle = false, useStress = false }) {
  stress = useStress;
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'pt-BR', serviceWorkers: 'allow' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('requestfailed', (q) => errors.push(`requestfailed ${q.url().replace(base, '')} ${q.failure()?.errorText}`));
  const cdp = await context.newCDPSession(page);
  // First load registers the MSW worker unthrottled (cold start); the measured load runs controlled by it.
  await page.goto(`${base}/resort-demo?${QUERY}&view=plan`);
  await page.waitForSelector('[data-testid^="room-"]', { timeout: 30_000 });
  if (throttle) {
    shaping = SHAPE_4G;
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  }
  const url = `${base}/resort-demo?${QUERY}&view=${view}&perf=1`;
  const t0 = Date.now();
  await page.goto(url);
  await page.waitForSelector('[data-testid^="room-"], canvas', { timeout: 60_000 });
  let ready = true;
  if (view === '3d') {
    ready = await page
      .waitForFunction(() => performance.getEntriesByName('r3d:scene-ready').length > 0, null, { timeout: 120_000 })
      .then(() => true, () => false);
    await page.waitForTimeout(3000); // let the frame sampler collect idle-orbit frames
  }
  const wall = Date.now() - t0;
  const data = await page.evaluate(() => {
    const mark = (n) => performance.getEntriesByName(n, 'mark')[0]?.startTime ?? null;
    const glb = performance.getEntriesByType('resource').filter((r) => r.name.endsWith('.glb')).map((r) => ({ url: r.name.replace(location.origin, ''), transferBytes: r.transferSize, bodyBytes: r.encodedBodySize, ms: Math.round(r.duration) }));
    const js = performance.getEntriesByType('resource').filter((r) => r.name.endsWith('.js'));
    const nav = performance.getEntriesByType('navigation')[0];
    return {
      marks: { plan2dInteractive: mark('r3d:plan2d-interactive'), sceneRequested: mark('r3d:scene-requested'), sceneReady: mark('r3d:scene-ready') },
      domContentLoaded: nav ? Math.round(nav.domContentLoadedEventEnd) : null,
      jsRequests: js.length,
      glb,
      frames: window.__r3dPerf?.summary() ?? null,
      rooms: document.querySelectorAll('[data-testid^="room-"]').length,
      pois: document.querySelectorAll('[data-testid^="poi-"]').length,
      canvas: !!document.querySelector('canvas'),
    };
  });
  const r = (x) => (x == null ? null : Math.round(x));
  const result = {
    name, view, throttle: throttle ? 'fast-4g + cpu4x' : 'none', model: useStress ? `stress (${stressGlb.byteLength} B, ${STRESS_SEGMENTS}² grid)` : 'test boxes',
    ready, wallMs: wall,
    plan2dInteractiveMs: r(data.marks.plan2dInteractive),
    sceneRequestedMs: r(data.marks.sceneRequested),
    sceneReadyMs: r(data.marks.sceneReady),
    sceneLoadMs: data.marks.sceneReady != null && data.marks.sceneRequested != null ? r(data.marks.sceneReady - data.marks.sceneRequested) : null,
    glb: data.glb, frames: data.frames, rooms: data.rooms, pois: data.pois, canvas: data.canvas, errors,
  };
  shaping = null;
  await page.screenshot({ path: join(outDir, `${name}.png`) });
  await context.close();
  console.log(JSON.stringify(result));
  return result;
}

const results = [];
try {
  results.push(await run('plan-desktop', { view: 'plan' }));
  results.push(await run('3d-test-model', { view: '3d' }));
  results.push(await run('3d-stress-model', { view: '3d', useStress: true }));
  results.push(await run('3d-stress-model-4g', { view: '3d', useStress: true, throttle: true }));
} finally {
  await browser.close();
  server.close();
}
writeFileSync(join(outDir, 'spike-report.json'), JSON.stringify({ browser: browserName, date: new Date().toISOString(), results }, null, 2));
console.log(`report: ${join(outDir, 'spike-report.json')}`);
