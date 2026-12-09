import { describe, expect, it } from 'vitest';
import { resolveAssetUrl } from '../src';

describe('resolveAssetUrl', () => {
  it('keeps root-relative paths under the asset base (GUEST_BASE_PATH)', () => {
    expect(resolveAssetUrl('/assets/resort-demo/logo.svg', '/repo/')).toBe(new URL('/repo/assets/resort-demo/logo.svg', location.href).href);
    expect(resolveAssetUrl('/assets/resort-demo/logo.svg', '/')).toBe(new URL('/assets/resort-demo/logo.svg', location.href).href);
    expect(resolveAssetUrl('assets/m.glb', 'https://cdn.example.test/base')).toBe('https://cdn.example.test/base/assets/m.glb');
  });

  it('leaves absolute and protocol-relative URLs unchanged', () => {
    expect(resolveAssetUrl('https://cdn.example.test/logo.svg', '/repo/')).toBe('https://cdn.example.test/logo.svg');
    expect(resolveAssetUrl('//cdn.example.test/logo.svg', '/repo/')).toBe('//cdn.example.test/logo.svg');
    expect(resolveAssetUrl('data:image/svg+xml,%3Csvg/%3E', '/repo/')).toBe('data:image/svg+xml,%3Csvg/%3E');
  });
});
