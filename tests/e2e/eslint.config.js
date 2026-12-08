import { createConfig } from '@resort3d/tooling/eslint';

// Mesmas regras do frontend (inclui a proibição de three); relatórios do Playwright fora do lint.
export default createConfig({ ignores: ['playwright-report/**', 'test-results/**', 'blob-report/**'] });
