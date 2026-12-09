// F2-GATE-D02: renaming a C1 token used only through var() must fail the build.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { baseTokenVariables } from '@resort3d/ui';

const root = resolve(import.meta.dirname, '../../..');
const files = ['packages/ui/src/styles.css', 'apps/guest/src/styles/app.css', 'packages/scene/src/plan2d-controller.ts'];

describe('CSS custom properties', () => {
  it('every var(--…) used by the front exists in the C1 tokens or is declared locally', () => {
    const sources = files.map((f) => readFileSync(resolve(root, f), 'utf8'));
    const declared = new Set(['--radius-scale', ...Object.keys(baseTokenVariables()), ...sources.flatMap((s) => [...s.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]!))]);
    const used = sources.flatMap((s) => [...s.matchAll(/var\((--[\w-]+)/g)].map((m) => m[1]!));
    expect(used.length).toBeGreaterThan(50);
    expect([...new Set(used)].filter((v) => !declared.has(v))).toEqual([]);
  });
});
