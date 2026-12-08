import { IssueCollector } from '../../../shared/kernel/index.js';

export const MAX_MODEL_BYTES = 50 * 1024 * 1024;
const FILE_NAME = /^[A-Za-z0-9._-]+\.(glb|gltf)$/;

export type ModelFormat = 'glTF-binary' | 'glTF';

/** A 3D model the manager wants to upload (validated before issuing a pre-signed URL in S5). */
export class ModelUpload {
  private constructor(
    readonly fileName: string,
    readonly bytes: number,
    readonly format: ModelFormat,
  ) {}

  static create(fileName: string, bytes: number, format: string): ModelUpload {
    const issues = new IssueCollector();
    if (!FILE_NAME.test(fileName)) issues.add('MODEL_FILE_NAME_INVALID', 'Nome do arquivo: letras, números, ".", "_" ou "-", terminando em .glb ou .gltf.', '/fileName');
    if (!Number.isInteger(bytes) || bytes <= 0 || bytes > MAX_MODEL_BYTES) issues.add('MODEL_SIZE_INVALID', `Tamanho deve ser de 1 byte a ${MAX_MODEL_BYTES} bytes.`, '/bytes');
    if (format !== 'glTF-binary' && format !== 'glTF') issues.add('MODEL_FORMAT_INVALID', 'Formato deve ser glTF-binary ou glTF.', '/format');
    else if ((format === 'glTF-binary') !== fileName.endsWith('.glb')) issues.add('MODEL_FORMAT_MISMATCH', 'Extensão não confere com o formato (.glb = glTF-binary).', '/format');
    issues.throwIfAny();
    return new ModelUpload(fileName, bytes, format as ModelFormat);
  }
}

export interface NodeCheck {
  /** Rooms expected by the manifest whose node is missing in the model. */
  readonly missingNodes: string[];
  /** ROOM_/POI_ nodes in the model that no room or POI uses. */
  readonly orphanNodes: string[];
}

/** Compares node names found in an uploaded model with those the manifest expects. */
export function checkSceneNodes(modelNodes: readonly string[], expectedNodes: readonly string[]): NodeCheck {
  const model = new Set(modelNodes);
  const expected = new Set(expectedNodes);
  return {
    missingNodes: [...expected].filter((n) => !model.has(n)).sort(),
    orphanNodes: [...model].filter((n) => /^(ROOM|POI)_/.test(n) && !expected.has(n)).sort(),
  };
}
