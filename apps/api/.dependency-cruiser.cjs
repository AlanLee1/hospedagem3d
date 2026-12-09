/**
 * Architecture rules (ADR-0002): hexagonal layers inside each module and no cross-module imports.
 * Composition happens only in src/bootstrap. Run: npm run lint:arch -w apps/api
 */
const NPM = ['npm', 'npm-dev', 'npm-optional', 'npm-peer', 'npm-no-pkg', 'npm-unknown', 'core'];

module.exports = {
  forbidden: [
    {
      name: 'domain-no-framework',
      comment: 'Domain (modules/*/domain and shared/kernel) is plain TypeScript: no framework, ORM, SDK or Node API.',
      severity: 'error',
      from: { path: '^src/(modules/[^/]+/domain|shared/kernel)/' },
      to: { dependencyTypes: NPM },
    },
    {
      name: 'domain-only-kernel',
      comment: 'A domain imports only its own domain and the shared kernel.',
      severity: 'error',
      from: { path: '^src/modules/([^/]+)/domain/' },
      to: { pathNot: ['^src/modules/$1/domain/', '^src/shared/kernel/'] },
    },
    {
      name: 'kernel-self-contained',
      severity: 'error',
      from: { path: '^src/shared/kernel/' },
      to: { pathNot: '^src/shared/kernel/' },
    },
    {
      name: 'application-no-framework',
      comment: 'Use cases and ports do not depend on NestJS, Express or any SDK.',
      severity: 'error',
      from: { path: '^src/modules/[^/]+/application/' },
      to: { dependencyTypes: NPM },
    },
    {
      name: 'application-not-adapters',
      comment: 'Dependencies point inwards: application never imports adapters, seed, bootstrap or concrete engines.',
      severity: 'error',
      from: { path: '^src/modules/([^/]+)/application/' },
      to: { path: ['^src/modules/$1/adapters/', '^src/seed/', '^src/bootstrap/', '^src/shared/http/', '^src/shared/booking-engine/(fake|resilient|circuit)', '^src/shared/(db|cache)/'] },
    },
    {
      name: 'no-cross-module',
      comment: 'Modules talk only through public application services wired in src/bootstrap.',
      severity: 'error',
      from: { path: '^src/modules/([^/]+)/' },
      to: { path: '^src/modules/', pathNot: '^src/modules/$1/' },
    },
    {
      name: 'modules-not-bootstrap',
      severity: 'error',
      from: { path: '^src/modules/' },
      to: { path: '^src/bootstrap/' },
    },
    {
      name: 'shared-not-modules',
      severity: 'error',
      from: { path: '^src/shared/' },
      to: { path: ['^src/modules/', '^src/bootstrap/'] },
    },
    {
      name: 'no-circular',
      severity: 'error',
      from: {},
      to: { circular: true },
    },
    {
      name: 'not-to-unresolvable',
      severity: 'error',
      from: {},
      to: { couldNotResolve: true },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    exclude: { path: '[.]spec[.]ts$' },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.json' },
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default', 'types'],
      extensions: ['.ts', '.js', '.json'],
    },
  },
};
