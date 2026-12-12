import { describe, expect, it } from 'vitest';
import { DomainValidationError } from '../../../shared/kernel/index.js';
import { buildGlb } from '../../../../test/helpers/admin.js';
import { GLB_HEADER_BYTES, glbJsonLength, summarizeGltfJson } from './gltf-inspection.js';

describe('glTF inspection', () => {
  it('reads node names and compression extensions from the JSON chunk only', () => {
    const glb = buildGlb(['ROOM_A_101', 'POI_RECEPTION', 'ROOM_A_101', 'Mesh'], ['EXT_meshopt_compression', 'KHR_texture_basisu']);
    const length = glbJsonLength(glb.slice(0, GLB_HEADER_BYTES));
    const summary = summarizeGltfJson(glb.slice(GLB_HEADER_BYTES, GLB_HEADER_BYTES + length));
    expect(summary).toEqual({ nodeNames: ['Mesh', 'POI_RECEPTION', 'ROOM_A_101'], compression: ['ktx2', 'meshopt'] });
  });

  it('refuses what is not a glTF 2.0 binary', () => {
    expect(() => glbJsonLength(new Uint8Array(20))).toThrow(DomainValidationError);
    expect(() => glbJsonLength(new Uint8Array(3))).toThrow(DomainValidationError);
    expect(() => summarizeGltfJson(new TextEncoder().encode('{"asset":{"version":"1.0"}}'))).toThrow(DomainValidationError);
    expect(() => summarizeGltfJson(new TextEncoder().encode('nope'))).toThrow(DomainValidationError);
  });
});
