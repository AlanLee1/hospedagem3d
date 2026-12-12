import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { resolveEffectiveTheme } from './theme-colors.js';

const EXAMPLES = resolve(dirname(fileURLToPath(import.meta.url)), '../../../../../../contracts/design-tokens/examples');
const fixture = (name: string) => JSON.parse(readFileSync(resolve(EXAMPLES, `tenant-theme.${name}.expected.json`), 'utf8'));

describe('C1 contrast rule (port of contrast.py)', () => {
  it.each(['valid', 'bad-contrast'])('matches the normative fixture: %s', (name) => {
    const expected = fixture(name);
    const result = resolveEffectiveTheme({ primary: expected.input.primary, accent: expected.input.accent });
    expect(result.effective).toEqual(expected.effective);
    expect(result.status).toBe(expected.status);
    expect(result.warnings).toEqual(expected.warnings);
  });

  it('derives the CTA from an accessible custom accent without a warning', () => {
    const result = resolveEffectiveTheme({ primary: '#0E3B2E', accent: '#1F3A93' });
    expect(result.warnings).toEqual([]);
    expect(result.effective['color.action.cta']).toBe('#1F3A93');
  });
});
