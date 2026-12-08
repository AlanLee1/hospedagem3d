// Bundle budget (01-orquestrador "Metas transversais"): initial JS < 200 KB gzip without the 3D engine.
// Builds the app in API mode (production, no mock) and demo mode (MSW mock, GitHub Pages) and reports
// the gzip size of what index.html loads before any interaction versus the lazy chunks.
import { execSync } from 'node:child_process';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';

const BUDGET_KB = 200;
const root = resolve(import.meta.dirname, '..');
const kb = (n) => Math.round((n / 1024) * 10) / 10;
const gz = (file) => gzipSync(readFileSync(file), { level: 9 }).byteLength;

function build(outDir, env) {
  execSync(`npx vite build --outDir ${outDir} --emptyOutDir`, { cwd: root, stdio: 'ignore', env: { ...process.env, ...env } });
}

/** Static imports reachable from the entry (what runs before the first paint), following import statements. */
function initialJs(outDir) {
  const html = readFileSync(join(root, outDir, 'index.html'), 'utf8');
  const entries = [...html.matchAll(/<script[^>]+src="([^"]+)"|<link[^>]+rel="modulepreload"[^>]+href="([^"]+)"/g)].map((m) => m[1] ?? m[2]);
  const seen = new Set();
  const queue = entries.map((e) => e.replace(/^.*\/assets\//, 'assets/'));
  while (queue.length) {
    const f = queue.shift();
    if (seen.has(f)) continue;
    seen.add(f);
    const code = readFileSync(join(root, outDir, f), 'utf8');
    for (const m of code.matchAll(/(?:^|[;\n])\s*import\s*(?:[^'"()]*?from\s*)?["']\.\/([^"']+\.js)["']/g)) queue.push(`assets/${m[1]}`);
  }
  return [...seen];
}

function report(outDir, label) {
  const assets = readdirSync(join(root, outDir, 'assets')).filter((f) => f.endsWith('.js'));
  const initial = initialJs(outDir);
  const lazy = assets.map((f) => `assets/${f}`).filter((f) => !initial.includes(f));
  const size = (f) => gz(join(root, outDir, f));
  const initialGz = initial.reduce((s, f) => s + size(f), 0);
  const css = readdirSync(join(root, outDir, 'assets')).filter((f) => f.endsWith('.css')).reduce((s, f) => s + gz(join(root, outDir, 'assets', f)), 0);
  // In demo builds main.tsx awaits the MSW worker chunk before the first render: it is on the critical path.
  const mockChunk = lazy.find((f) => /\/browser-[^/]+\.js$/.test(f));
  return {
    mode: label,
    ...(mockChunk ? { demoCriticalPathGzipKB: kb(initialGz + size(mockChunk)), mockChunk } : {}),
    initialJsGzipKB: kb(initialGz),
    initialCssGzipKB: kb(css),
    withinBudget: kb(initialGz) < BUDGET_KB,
    initialChunks: initial.map((f) => ({ file: f, gzipKB: kb(size(f)) })),
    lazyChunks: lazy.map((f) => ({ file: f, gzipKB: kb(size(f)) })),
  };
}

build('dist-api', { VITE_API_MOCK: 'false', VITE_API_BASE_URL: 'http://localhost:3000' });
build('dist', {});
const results = [report('dist-api', 'produção (API real, sem mock)'), report('dist', 'demo GitHub Pages (MSW + resort fictício)')];
writeFileSync(join(root, 'bundle-report.json'), `${JSON.stringify({ budgetKB: BUDGET_KB, results }, null, 2)}\n`);
for (const r of results) {
  console.log(`\n${r.mode}: JS inicial ${r.initialJsGzipKB} KB gzip (meta < ${BUDGET_KB}) ${r.withinBudget ? 'OK' : 'ACIMA'} · CSS ${r.initialCssGzipKB} KB`);
  if (r.demoCriticalPathGzipKB) console.log(`  caminho crítico do demo (inclui o worker MSW ${r.mockChunk}): ${r.demoCriticalPathGzipKB} KB gzip`);
  for (const c of r.initialChunks) console.log(`  inicial  ${c.file}  ${c.gzipKB} KB`);
  for (const c of r.lazyChunks) console.log(`  sob demanda  ${c.file}  ${c.gzipKB} KB`);
}
if (results.some((r) => r.mode.startsWith('produção') && !r.withinBudget)) process.exit(1);
