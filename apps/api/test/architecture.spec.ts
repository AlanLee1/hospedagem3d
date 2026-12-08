import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';

const API_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CONFIG = resolve(API_DIR, '.dependency-cruiser.cjs');
/** Finds the dependency-cruiser CLI in the nearest node_modules (npm workspaces hoist it to the root). */
function findBin(start: string): string {
  for (let dir = start; ; dir = dirname(dir)) {
    const candidate = resolve(dir, 'node_modules/dependency-cruiser/bin/dependency-cruiser.mjs');
    if (existsSync(candidate)) return candidate;
    if (dirname(dir) === dir) throw new Error('dependency-cruiser não encontrado.');
  }
}
const BIN = findBin(API_DIR);

interface Violation {
  rule: { name: string };
  from: string;
  to: string;
}

function cruise(cwd: string): Violation[] {
  const out = execFileSync(process.execPath, [BIN, 'src', '--config', CONFIG, '--output-type', 'json', '--no-progress'], { cwd, encoding: 'utf8', maxBuffer: 50 * 1024 * 1024 });
  return JSON.parse(out).summary.violations as Violation[];
}

describe('architecture (dependency-cruiser, ADR-0002)', () => {
  it('the API source has no violations: domain without framework, no cross-module imports', () => {
    expect(cruise(API_DIR)).toEqual([]);
  });

  // A throw-away tree inside apps/api (so node_modules resolves) that breaks each rule on purpose.
  const probe = resolve(API_DIR, '.arch-probe');
  afterAll(() => rmSync(probe, { recursive: true, force: true }));

  it('the rules catch violations (negative control)', () => {
    rmSync(probe, { recursive: true, force: true });
    const file = (path: string, content: string) => {
      mkdirSync(dirname(resolve(probe, path)), { recursive: true });
      writeFileSync(resolve(probe, path), content);
    };
    file('tsconfig.json', JSON.stringify({ compilerOptions: { module: 'NodeNext', moduleResolution: 'NodeNext' } }));
    file('src/shared/kernel/money.ts', 'export const m = 1;\n');
    file('src/modules/b/domain/thing.ts', 'export const thing = 1;\n');
    file('src/modules/b/adapters/repo.ts', 'export const repo = 1;\n');
    file('src/modules/a/domain/bad.ts', "import { Injectable } from '@nestjs/common';\nimport { thing } from '../../b/domain/thing.js';\nexport const bad = [Injectable, thing];\n");
    file('src/modules/a/application/use-case.ts', "import { repo } from '../adapters/repo.js';\nexport const useCase = repo;\n");
    file('src/modules/a/adapters/repo.ts', "import { useCase } from '../application/use-case.js';\nexport const repo = useCase;\n");
    const names = new Set(cruise(probe).map((v) => v.rule.name));
    expect([...names].sort()).toEqual(expect.arrayContaining(['domain-no-framework', 'domain-only-kernel', 'no-cross-module', 'application-not-adapters', 'no-circular']));
  });
});
