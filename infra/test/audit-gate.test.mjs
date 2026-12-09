// Gate do npm audit de dev (infra/scripts/audit-dev-check.mjs) com relatórios sintéticos.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../scripts/audit-dev-check.mjs', import.meta.url));
const dir = mkdtempSync(join(tmpdir(), 'audit-gate-'));
after(() => rmSync(dir, { recursive: true, force: true }));

const file = (name, content) => {
  const path = join(dir, name);
  writeFileSync(path, content);
  return path;
};
const gate = (severity, row = '') =>
  spawnSync(process.execPath, [script], {
    encoding: 'utf8',
    env: {
      ...process.env,
      AUDIT_ALL_JSON: file('all.json', JSON.stringify({ vulnerabilities: severity ? { pkg: { severity } } : {} })),
      AUDIT_RUNTIME_JSON: file('runtime.json', JSON.stringify({ vulnerabilities: {} })),
      AUDIT_EXCEPTIONS: file('exceptions.md', `| Pacote | Severidade | Prazo | Dono | Motivo |\n|---|---|---|---|---|\n${row}\n`),
    },
  }).status;
const row = (severity, until = '2999-01-01') => `| pkg | ${severity} | ${until} | DevOps | teste |`;

test('sem achados passa', () => assert.equal(gate(null), 0));
test('high de dev sem exceção falha', () => assert.equal(gate('high'), 1));
test('high de dev com exceção no prazo passa', () => assert.equal(gate('high', row('high')), 0));
test('exceção vencida falha', () => assert.equal(gate('high', row('high', '2000-01-01')), 1));
test('critical falha mesmo com linha na tabela', () => assert.equal(gate('critical', row('critical')), 1));
test('critical falha com exceção de high', () => assert.equal(gate('critical', row('high')), 1));
test('linha de critical na tabela falha mesmo sem achado', () => assert.equal(gate(null, row('critical')), 1));
