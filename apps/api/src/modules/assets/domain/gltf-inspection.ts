import { DomainValidationError } from '../../../shared/kernel/index.js';
import type { ModelFormat } from './model-upload.js';

export type ModelCompression = 'meshopt' | 'draco' | 'ktx2';

/** Largest JSON chunk (glTF scene description) the API reads; real resort models have a few hundred KB. */
export const MAX_GLTF_JSON_BYTES = 8 * 1024 * 1024;
export const GLB_HEADER_BYTES = 20;

const GLB_MAGIC = 0x46546c67; // "glTF"
const JSON_CHUNK = 0x4e4f534a; // "JSON"

export interface GltfSummary {
  readonly nodeNames: string[];
  readonly compression: ModelCompression[];
}

const EXTENSIONS: Record<string, ModelCompression> = {
  EXT_meshopt_compression: 'meshopt',
  KHR_meshopt_compression: 'meshopt',
  KHR_draco_mesh_compression: 'draco',
  KHR_texture_basisu: 'ktx2',
};

const invalid = (message: string) => DomainValidationError.single('MODEL_INVALID', message, '/assetId');

/** From the first 20 bytes of a .glb: how many bytes the JSON chunk has. */
export function glbJsonLength(header: Uint8Array): number {
  if (header.length < GLB_HEADER_BYTES) throw invalid('O arquivo não é um glTF binário (.glb) válido: cabeçalho incompleto.');
  const view = new DataView(header.buffer, header.byteOffset, header.byteLength);
  if (view.getUint32(0, true) !== GLB_MAGIC) throw invalid('O arquivo não é um glTF binário (.glb): assinatura inválida.');
  if (view.getUint32(4, true) !== 2) throw invalid('Só glTF 2.0 é aceito.');
  if (view.getUint32(16, true) !== JSON_CHUNK) throw invalid('O primeiro bloco do .glb deve ser o JSON da cena.');
  const length = view.getUint32(12, true);
  if (length === 0 || length > MAX_GLTF_JSON_BYTES) throw invalid(`A descrição da cena do .glb é grande demais (limite ${MAX_GLTF_JSON_BYTES} bytes).`);
  return length;
}

/** Node names and compression extensions of a glTF JSON document. Nothing else is read from the model. */
export function summarizeGltfJson(json: Uint8Array): GltfSummary {
  let doc: unknown;
  try {
    doc = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(json));
  } catch {
    throw invalid('A descrição da cena do modelo não é um JSON válido.');
  }
  if (typeof doc !== 'object' || doc === null) throw invalid('A descrição da cena do modelo é inválida.');
  const { asset, nodes, extensionsUsed } = doc as { asset?: { version?: unknown }; nodes?: unknown; extensionsUsed?: unknown };
  if (asset?.version !== '2.0') throw invalid('Só glTF 2.0 é aceito.');
  const names = Array.isArray(nodes) ? nodes.flatMap((n: unknown) => (typeof (n as { name?: unknown })?.name === 'string' ? [(n as { name: string }).name] : [])) : [];
  const compression = new Set<ModelCompression>();
  for (const ext of Array.isArray(extensionsUsed) ? extensionsUsed : []) {
    const mapped = typeof ext === 'string' ? EXTENSIONS[ext] : undefined;
    if (mapped) compression.add(mapped);
  }
  return { nodeNames: [...new Set(names)].sort(), compression: [...compression].sort() };
}

export const isBinary = (format: ModelFormat) => format === 'glTF-binary';
