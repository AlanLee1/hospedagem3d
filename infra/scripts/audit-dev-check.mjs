// Gate do npm audit para devDependencies (infra/audit/exceptions.md).
// Critical sempre falha: não existe exceção de critical, nem em dev (decisão do Orquestrador, F1-OPS).
// High que só existe com as devDependencies falha se não estiver na lista ou se o prazo vencer.
// Runtime é coberto por `npm run audit:deps`.
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const RANK = { info: 0, low: 1, moderate: 2, high: 3, critical: 4 };
// AUDIT_ALL_JSON / AUDIT_RUNTIME_JSON / AUDIT_EXCEPTIONS: arquivos com a saída de `npm audit --json` (testes do próprio gate).
const audit = (args) => {
  const file = args ? process.env.AUDIT_RUNTIME_JSON : process.env.AUDIT_ALL_JSON;
  if (file) return JSON.parse(readFileSync(file, 'utf8'));
  try {
    return JSON.parse(execSync(`npm audit --json ${args}`, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
  } catch (e) {
    return JSON.parse(e.stdout); // npm audit sai com 1 quando há achados
  }
};
const highPlus = (report) =>
  Object.fromEntries(Object.entries(report.vulnerabilities ?? {}).filter(([, v]) => RANK[v.severity] >= RANK.high));

const all = highPlus(audit(''));
const runtime = highPlus(audit('--omit=dev'));
const devOnly = Object.entries(all).filter(([name]) => !(name in runtime));

const rows = readFileSync(process.env.AUDIT_EXCEPTIONS ?? new URL('../audit/exceptions.md', import.meta.url), 'utf8')
  .split('\n')
  .filter((l) => /^\|\s*[^|\s-][^|]*\|\s*(high|critical)\s*\|/.test(l))
  .map((l) => l.split('|').map((c) => c.trim()))
  .map(([, pkg, severity, until, owner]) => ({ pkg, severity, until, owner }));
const exceptions = new Map(rows.map((r) => [r.pkg, r]));
const today = new Date().toISOString().slice(0, 10);

const problems = [];
// Uma linha de critical na tabela é erro mesmo sem achado correspondente.
for (const r of rows) if (r.severity === 'critical') problems.push(`${r.pkg}: exceção de critical não é permitida; remova a linha`);
for (const [name, v] of devOnly) {
  const ex = exceptions.get(name);
  if (v.severity === 'critical') problems.push(`${name}: critical não admite exceção`);
  else if (!ex) problems.push(`${name} (${v.severity}): fora da lista de exceções`);
  else if (ex.until < today) problems.push(`${name}: exceção vencida em ${ex.until} (dono: ${ex.owner})`);
  else console.log(`exceção ok   ${name} (${v.severity}) até ${ex.until} · ${ex.owner}`);
}
for (const r of rows) if (!(r.pkg in all)) console.log(`exceção sem achado (pode sair da lista): ${r.pkg}`);
if (Object.keys(runtime).length) problems.push(`runtime com high/critical: ${Object.keys(runtime).join(', ')} (ver npm run audit:deps)`);

if (problems.length) {
  console.error(`audit-dev-check: ${problems.length} problema(s):\n- ${problems.join('\n- ')}`);
  process.exit(1);
}
console.log(`audit-dev-check: ok (${devOnly.length} achado(s) de dev, todos com exceção válida; runtime limpo)`);
