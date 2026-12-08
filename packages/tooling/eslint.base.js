// Shared ESLint flat config for the frontend workspaces.
// Rule of ADR-0001 / prompt 03: the UI never imports Three.js; only packages/scene may.
import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export const THREE_IMPORT_MESSAGE =
  'Three.js só pode ser importado em packages/scene (porta SceneController, C6). A UI fala com o 3D pela porta.';

/** Restricted imports applied everywhere except packages/scene/src/three. */
export const noThreeRule = [
  'error',
  {
    patterns: [
      { regex: '^(three|@react-three/[^/]+)(/.*)?$', message: THREE_IMPORT_MESSAGE },
    ],
  },
];

/** Apps must load the 3D adapter lazily (dynamic import) so it stays out of the initial bundle. */
export const noStaticThreeAdapterRule = [
  'error',
  {
    patterns: [
      { regex: '^(three|@react-three/[^/]+)(/.*)?$', message: THREE_IMPORT_MESSAGE },
      {
        regex: '^@resort3d/scene/three$',
        message: 'Carregue o adaptador 3D sob demanda: await import("@resort3d/scene/three").',
      },
    ],
  },
];

/**
 * `no-restricted-imports` ignores `import()` (F1-FE-D02); this catches dynamic imports of three
 * (string or template literal). esquery regexes cannot contain '/', hence \W.
 */
const THREE_SOURCE = String.raw`/^(three|@react-three\W\w+)(\W|$)/`;
export const noDynamicThreeRule = [
  'error',
  {
    selector: `ImportExpression[source.value=${THREE_SOURCE}]`,
    message: THREE_IMPORT_MESSAGE,
  },
  {
    selector: `ImportExpression > TemplateLiteral.source[quasis.0.value.raw=${THREE_SOURCE}]`,
    message: THREE_IMPORT_MESSAGE,
  },
];

/**
 * @param {{ allowThreeIn?: string[], app?: boolean, react?: boolean, ignores?: string[] }} [opts]
 */
export function createConfig(opts = {}) {
  const { allowThreeIn = [], app = false, react = false, ignores = [] } = opts;
  return tseslint.config(
    { ignores: ['dist/**', 'dist-*/**', 'coverage/**', '**/generated/**', 'public/mockServiceWorker.js', ...ignores] },
    js.configs.recommended,
    ...tseslint.configs.recommended,
    {
      languageOptions: {
        ecmaVersion: 2023,
        sourceType: 'module',
        globals: { ...globals.browser, ...globals.node },
      },
      rules: {
        '@typescript-eslint/consistent-type-imports': ['error', { fixStyle: 'inline-type-imports' }],
        '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
        'no-console': ['error', { allow: ['warn', 'error'] }],
        'no-restricted-imports': app ? noStaticThreeAdapterRule : noThreeRule,
        'no-restricted-syntax': noDynamicThreeRule,
      },
    },
    ...(react
      ? [
          {
            plugins: { 'react-hooks': reactHooks },
            rules: {
              'react-hooks/rules-of-hooks': 'error',
              'react-hooks/exhaustive-deps': 'error',
            },
          },
        ]
      : []),
    ...(allowThreeIn.length > 0 ? [{ files: allowThreeIn, rules: { 'no-restricted-imports': 'off', 'no-restricted-syntax': 'off' } }] : []),
    {
      files: ['**/*.test.ts', '**/*.test.tsx', 'scripts/**', '**/*.config.*'],
      rules: { 'no-console': 'off' },
    },
  );
}
