import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // SWC compiles the legacy decorators NestJS needs (with metadata) during tests.
  plugins: [
    swc.vite({
      module: { type: 'es6' },
      jsc: {
        target: 'es2022',
        parser: { syntax: 'typescript', decorators: true },
        transform: { legacyDecorator: true, decoratorMetadata: true },
      },
    }),
  ],
  test: {
    environment: 'node',
    include: ['src/**/*.spec.ts', 'test/**/*.spec.ts'],
    testTimeout: 20_000,
    coverage: {
      provider: 'v8',
      reporter: ['text-summary', 'text', 'json-summary'],
      // The ≥ 80 % gate applies to the domain and the use cases (application) of every module.
      include: ['src/shared/kernel/**/*.ts', 'src/modules/*/domain/**/*.ts', 'src/modules/*/application/**/*.ts'],
      exclude: ['**/*.spec.ts', '**/index.ts'],
      thresholds: { lines: 80, statements: 80, functions: 80, branches: 80 },
    },
  },
});
