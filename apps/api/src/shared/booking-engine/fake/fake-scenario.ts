/** Behaviours the fake engine can simulate (QA strategy 4.1). */
export const FAKE_SCENARIOS = ['ok', 'slow', 'down', 'invalid', 'sold-out'] as const;
export type FakeScenario = (typeof FAKE_SCENARIOS)[number];

/** Portuguese names used in the QA strategy are accepted as aliases. */
const ALIASES: Record<string, FakeScenario> = {
  normal: 'ok',
  lento: 'slow',
  'fora-do-ar': 'down',
  'dados-invalidos': 'invalid',
  esgotado: 'sold-out',
};

export function parseFakeScenario(value: string | undefined | null): FakeScenario | undefined {
  if (value === undefined || value === null) return undefined;
  const normalized = value.trim().toLowerCase();
  if ((FAKE_SCENARIOS as readonly string[]).includes(normalized)) return normalized as FakeScenario;
  return ALIASES[normalized];
}
