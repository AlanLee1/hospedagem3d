import { defineConfig, devices } from '@playwright/test';

/**
 * Suíte e2e do QA (docs/qa/estrategia.md, seções 2, 3 e 7).
 *
 * Local (sem Docker): build estático do apps/guest em modo demo (MSW com as fixtures gravadas da API)
 * servido pelo `vite preview` na porta 4173. CI (compose): defina E2E_BASE_URL e o servidor local não sobe.
 *
 * Variáveis:
 * - E2E_BASE_URL   alvo já em pé (ex.: proxy do compose). Sem ela, sobe o build + preview do apps/guest.
 * - E2E_SKIP_BUILD =1 reaproveita o dist/ existente (só `vite preview`).
 * - E2E_CHANNEL    canal do navegador (ex.: msedge, chrome) quando `npx playwright install` não for possível.
 */
const PORT = 4173;
const external = process.env.E2E_BASE_URL;
const baseURL = external ?? `http://localhost:${PORT}`;
const channel = process.env.E2E_CHANNEL || undefined;
const CI = !!process.env.CI;

const pixel5 = devices['Pixel 5'];
const desktopChrome = devices['Desktop Chrome'];

export default defineConfig({
  testDir: './specs',
  fullyParallel: true,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  workers: CI ? 2 : undefined,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  reporter: CI ? [['list'], ['html', { open: 'never' }], ['json', { outputFile: 'test-results/results.json' }]] : [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL,
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  projects: [
    // Android intermediário (Chromium, Pixel 5): base rápida dos fluxos.
    { name: 'android-mid', use: { ...pixel5, channel } },
    // Desktop 1440 × 900.
    { name: 'desktop-chrome', use: { ...desktopChrome, viewport: { width: 1440, height: 900 }, channel } },
    // Sem WebGL: todo fluxo precisa funcionar com planta 2D + lista.
    {
      name: 'sem-webgl',
      use: { ...pixel5, channel, launchOptions: { args: ['--disable-webgl', '--disable-3d-apis'] } },
      metadata: { webgl: false },
    },
    // Próximos (estrategia.md 3.1), quando houver motor instalado/CI: iphone-safari (WebKit), desktop-firefox,
    // sem-webgl-desktop (Firefox), android-mid-4g (CDP), movimento-reduzido.
  ],
  webServer: external
    ? undefined
    : {
        command: process.env.E2E_SKIP_BUILD
          ? 'npm run preview -w @resort3d/guest'
          : 'npm run build -w @resort3d/guest && npm run preview -w @resort3d/guest',
        cwd: '../..',
        url: `${baseURL}/resort-demo`,
        reuseExistingServer: !CI,
        timeout: 180_000,
        stdout: 'ignore',
        stderr: 'pipe',
      },
});
