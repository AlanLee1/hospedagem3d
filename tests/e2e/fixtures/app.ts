import { type Page, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

export const MARKS = {
  plan2dInteractive: 'r3d:plan2d-interactive',
  sceneRequested: 'r3d:scene-requested',
  sceneReady: 'r3d:scene-ready',
} as const;

/** Espera uma marca User Timing do app (estrategia.md 6.1) e devolve o startTime em ms. */
export async function waitForMark(page: Page, name: string, timeout = 20_000): Promise<number> {
  const handle = await page.waitForFunction((n) => performance.getEntriesByName(n, 'mark')[0]?.startTime ?? false, name, { timeout });
  return (await handle.jsonValue()) as number;
}

export async function hasMark(page: Page, name: string): Promise<boolean> {
  return page.evaluate((n) => performance.getEntriesByName(n, 'mark').length > 0, name);
}

/** Teste de guarda do perfil sem-webgl: os dois contextos precisam ser null. */
export async function webglContexts(page: Page): Promise<{ webgl2: boolean; webgl: boolean }> {
  return page.evaluate(() => {
    const c = document.createElement('canvas');
    const webgl2 = !!c.getContext('webgl2');
    const webgl = !!document.createElement('canvas').getContext('webgl');
    return { webgl2, webgl };
  });
}

export async function analyticsNames(page: Page): Promise<string[]> {
  return page.evaluate(() => ((window as unknown as { __r3dAnalytics?: { name: string }[] }).__r3dAnalytics ?? []).map((e) => e.name));
}

/**
 * Regras axe com defeito aberto e registrado (estrategia.md 2: só com ID de defeito).
 * Cada entrada sai daqui quando o defeito for corrigido. Vazio desde o F1-FE ciclo 2
 * (`label-content-name-mismatch`, F1-FE-D01, corrigido e retestado em 2026-12-08).
 */
export const KNOWN_AXE_DEFECTS: Record<string, string> = {};

/** axe com as tags WCAG 2.2 AA da estratégia (6.3); devolve só violações serious/critical. */
export async function seriousAxeViolations(page: Page) {
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .disableRules(Object.keys(KNOWN_AXE_DEFECTS))
    .analyze();
  return result.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.map((n) => n.target.join(' ')).slice(0, 5) }));
}

export async function expectPlanInteractive(page: Page) {
  const plan = page.getByTestId('floor-plan');
  await expect(plan).toBeVisible();
  await expect(plan.locator('[data-testid^="room-"][role="button"]').first()).toBeVisible();
  await waitForMark(page, MARKS.plan2dInteractive);
}
