import { describe, expect, it } from 'vitest';
import { DomainValidationError } from '../../../shared/kernel/index.js';
import { MAX_MODEL_BYTES, ModelUpload, checkSceneNodes } from './model-upload.js';

const codes = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    if (e instanceof DomainValidationError) return e.issues.map((i) => i.code);
    throw e;
  }
  return [];
};

describe('ModelUpload', () => {
  it('accepts a glb within the size limit', () => {
    expect(ModelUpload.create('resort.glb', 18_000_000, 'glTF-binary').format).toBe('glTF-binary');
  });
  it('rejects bad names, sizes, formats and mismatches', () => {
    expect(codes(() => ModelUpload.create('../x.fbx', MAX_MODEL_BYTES + 1, 'fbx'))).toEqual(['MODEL_FILE_NAME_INVALID', 'MODEL_SIZE_INVALID', 'MODEL_FORMAT_INVALID']);
    expect(codes(() => ModelUpload.create('resort.gltf', 10, 'glTF-binary'))).toEqual(['MODEL_FORMAT_MISMATCH']);
  });
});

describe('checkSceneNodes', () => {
  it('lists missing and orphan nodes', () => {
    expect(checkSceneNodes(['ROOM_A_101', 'ROOM_A_999', 'POI_Spa', 'Tree_01'], ['ROOM_A_101', 'ROOM_A_102', 'POI_Spa'])).toEqual({
      missingNodes: ['ROOM_A_102'],
      orphanNodes: ['ROOM_A_999'],
    });
  });
});
