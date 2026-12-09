// C8 (contracts/runtime.md) × .env.example × compose.yaml × código. Rodar: npm run test:infra
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const matches = (text, re) => [...text.matchAll(re)].map((m) => m[1]);
const missing = (names, from) => [...new Set(names)].filter((n) => !from.has(n)).sort();

const contract = read('contracts/runtime.md');
const section = (start, end) => {
  const from = contract.indexOf(start);
  const to = contract.indexOf(end, from);
  assert.ok(from >= 0 && to > from, `seção não encontrada no C8: ${start}`);
  return contract.slice(from, to);
};
const tableRows = (text) => text.split('\n').filter((l) => l.startsWith('| `')).map((l) => l.split('|').map((c) => c.trim()));
const upper = /`([A-Z][A-Z0-9_]+)`/g;

const apiRows = tableRows(section('### 2.1', '### 2.2'));
const apiVars = new Set(apiRows.flatMap((r) => matches(r[1], upper)));
const guestVars = new Set(tableRows(section('### 2.2', '### 2.3')).flatMap((r) => matches(r[1], upper)));
const devVars = new Set(matches(section('### 2.3', '## 3.'), upper));
const contractVars = new Set([...apiVars, ...guestVars, ...devVars]);

const example = new Map(
  read('.env.example').split('\n').filter((l) => /^[A-Z]/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]),
);
const compose = read('compose.yaml');
const composeKeys = matches(compose, /^\s+([A-Z][A-Z0-9_]+):/gm);
const composeInterpolated = matches(compose, /(?<!\$)\$\{([A-Z][A-Z0-9_]+)/g);
const guestArgs = matches(read('apps/guest/Dockerfile'), /^ARG ([A-Z][A-Z0-9_]+)/gm);

test('as três tabelas da seção 2 foram lidas', () => {
  assert.ok(apiVars.size > 10 && guestVars.size >= 5 && devVars.size > 5);
});

test('toda variável do .env.example está no C8', () => {
  assert.deepEqual(missing(example.keys(), contractVars), []);
});

test('toda variável do C8 está no .env.example, no compose ou no build do guest', () => {
  assert.deepEqual(missing(contractVars, new Set([...example.keys(), ...composeKeys, ...guestArgs])), []);
});

test('toda variável interpolada no compose está no .env.example', () => {
  // CI é definida pelo próprio runner.
  assert.deepEqual(missing(composeInterpolated, new Set([...example.keys(), 'CI'])), []);
});

test('toda variável lida pela API está na tabela 2.1', () => {
  const config = read('apps/api/src/bootstrap/config.ts');
  const used = matches(config, /(?:env\.|int\(env, ')([A-Z][A-Z0-9_]+)/g);
  assert.ok(used.length > 5);
  assert.deepEqual(missing(used, apiVars), []);
});

test('toda variável de build lida pelo guest está na tabela 2.2', () => {
  const root = new URL('../../apps/guest/', import.meta.url);
  const sources = readdirSync(new URL('src/', root), { recursive: true })
    .filter((f) => /\.tsx?$/.test(f))
    .map((f) => `src/${f.replaceAll('\\', '/')}`);
  const used = [...sources, 'vite.config.ts'].flatMap((f) =>
    matches(read(`apps/guest/${f}`), /(?:import\.meta\.env|process\.env)\.((?:VITE|GUEST)_[A-Z0-9_]+)/g),
  );
  assert.ok(used.length > 0);
  assert.deepEqual(missing(used, guestVars), []);
});

test('padrões da tabela 2.1 coincidem com o .env.example', () => {
  const diverging = apiRows.flatMap((r) => {
    const [name] = matches(r[1], upper);
    const fallback = /^`([^`]+)`$/.exec(r[3])?.[1];
    const value = example.get(name);
    return fallback && value && value !== fallback ? [`${name}: C8=${fallback} .env.example=${value}`] : [];
  });
  assert.deepEqual(diverging, []);
});

test('segredos vêm vazios no .env.example', () => {
  const filled = [...example].filter(([k, v]) => /PASSWORD|SECRET|ACCESS_KEY/.test(k) && v !== '').map(([k]) => k);
  assert.deepEqual(filled, []);
});
