import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { baseTokenVariables, Button, ensureBaseTokens, StateView, StatusBanner, TOKENS_VERSION, tokenValue } from '../src';

describe('C1 tokens → CSS custom properties', () => {
  const vars = baseTokenVariables();

  it('maps colours, references, radius scale, typography, shadows and motion', () => {
    expect(TOKENS_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
    expect(vars['--color-action-cta']).toBe('#A9521F');
    expect(vars['--color-action-primary']).toBe('var(--color-brand-primary)');
    expect(vars['--color-text-link']).toBe('var(--color-brand-primary)');
    expect(vars['--color-3d-unavailable-ring']).toBe('#7C8580');
    expect(vars['--radius-md']).toBe('calc(12px * var(--radius-scale))');
    expect(vars['--radius-pill']).toBe('999px');
    expect(vars['--typography-title-1-font-family']).toBe('var(--font-display)');
    expect(vars['--typography-eyebrow-letter-spacing']).toBe('0.08em');
    expect(vars['--font-body']).toBe('Manrope, system-ui, sans-serif');
    expect(vars['--shadow-focus']).toBe('0px 0px 0px 3px var(--color-feedback-focus-ring)');
    expect(vars['--shadow-focus-on-dark']).toContain(', ');
    expect(vars['--motion-camera-duration']).toBe('900ms');
    expect(vars['--motion-camera-easing']).toBe('cubic-bezier(0.4, 0, 0.2, 1)');
    expect(tokenValue('color.action.primary')).toBe('#0E3B2E');
    expect(() => tokenValue('color.nope')).toThrow();
  });

  it('injects the base tokens once', () => {
    ensureBaseTokens(document);
    ensureBaseTokens(document);
    expect(document.querySelectorAll('#r3d-base-tokens')).toHaveLength(1);
    expect(document.getElementById('r3d-base-tokens')!.textContent).toContain('--color-surface-scene:#174A3A');
  });
});

describe('base components', () => {
  it('Button, StatusBanner (status vs alert, bold) and StateView (focus on h1)', () => {
    render(
      <>
        <Button variant="cta" loading>Ver</Button>
        <StatusBanner tone="info" text="**Conexão lenta.** A planta." testId="b1" />
        <StatusBanner tone="warn" urgent text="Sem internet" onDismiss={() => undefined} dismissLabel="Fechar" />
        <StateView icon="!" title="Não encontramos este resort" text="Confira" footnote="code" />
      </>,
    );
    expect(screen.getByRole('button', { name: 'Ver' })).toHaveProperty('className', 'r3d-btn r3d-btn--cta r3d-btn--md');
    expect(screen.getByRole('status').querySelector('strong')?.textContent).toBe('Conexão lenta.');
    expect(screen.getByRole('alert').textContent).toContain('Sem internet');
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1 }));
  });
});
