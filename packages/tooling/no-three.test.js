// Proves the lint rule: importing three outside packages/scene fails; inside packages/scene/src/three it passes.
import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';
import { createConfig } from './eslint.base.js';

async function lint(code, filePath, opts) {
  const eslint = new ESLint({ overrideConfigFile: true, overrideConfig: createConfig(opts), cwd: import.meta.dirname });
  const [result] = await eslint.lintText(code, { filePath });
  return result.messages.filter((m) => m.ruleId === 'no-restricted-imports' || m.ruleId === 'no-restricted-syntax');
}

describe('no-restricted-imports: three', () => {
  it('rejects three in a UI/package file', async () => {
    expect(await lint("import * as THREE from 'three';\nexport const x = THREE;\n", 'src/ui.ts')).toHaveLength(1);
    expect(await lint("import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';\nexport const x = GLTFLoader;\n", 'src/ui.ts')).toHaveLength(1);
  });
  it('rejects a dynamic import of three (F1-FE-D02), in packages and apps', async () => {
    expect(await lint("export const load = () => import('three');\n", 'src/ui.ts')).toHaveLength(1);
    expect(await lint("export const load = () => import('three/examples/jsm/loaders/GLTFLoader.js');\n", 'src/app.ts', { app: true })).toHaveLength(1);
    expect(await lint('export const load = () => import(`@react-three/fiber`);\n', 'src/ui.ts')).toHaveLength(1);
    expect(await lint("export const load = () => import('threejs-helpers');\n", 'src/ui.ts')).toHaveLength(0);
    expect(await lint("export const load = () => import('three');\n", 'src/three/adapter.ts', { allowThreeIn: ['src/three/**'] })).toHaveLength(0);
  });
  it('allows three inside the scene adapter folder', async () => {
    const messages = await lint("import * as THREE from 'three';\nexport const x = THREE;\n", 'src/three/adapter.ts', { allowThreeIn: ['src/three/**'] });
    expect(messages).toHaveLength(0);
  });
  it('rejects a static import of the 3D adapter in apps (must be lazy)', async () => {
    const msgs = await lint("import { ThreeSceneController } from '@resort3d/scene/three';\nexport const x = ThreeSceneController;\n", 'src/app.ts', { app: true });
    expect(msgs).toHaveLength(1);
    const lazy = await lint("export const load = () => import('@resort3d/scene/three');\n", 'src/app.ts', { app: true });
    expect(lazy).toHaveLength(0);
  });
});
