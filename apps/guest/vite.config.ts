/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react';
import { copyFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

/** GitHub Pages has no SPA fallback: 404.html = index.html makes deep links (/<base>/resort-demo?…) work. */
function spaFallback(): Plugin {
  let outDir = 'dist';
  return {
    name: 'r3d-spa-fallback',
    apply: 'build',
    configResolved(c) {
      outDir = c.build.outDir;
    },
    closeBundle() {
      copyFileSync(resolve(outDir, 'index.html'), resolve(outDir, '404.html'));
    },
  };
}

export default defineConfig({
  // GUEST_BASE_PATH=/<repo>/ for GitHub Pages; "/" locally and in the container.
  base: process.env.GUEST_BASE_PATH ?? '/',
  plugins: [react(), spaFallback()],
  build: { target: 'es2022', sourcemap: true, chunkSizeWarningLimit: 700 },
  test: {
    environment: 'jsdom',
    setupFiles: ['test/setup.ts'],
    coverage: { provider: 'v8', include: ['src/**'], exclude: ['src/main.tsx', 'src/mocks/browser.ts'] },
  },
});
