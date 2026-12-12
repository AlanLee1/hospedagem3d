import type { TenantId } from '../../../../shared/kernel/index.js';

/** An uploaded and inspected 3D model (from the `assets` module). */
export interface SceneModelInfo {
  readonly assetId: string;
  readonly url: string;
  readonly format: 'glTF-binary' | 'glTF';
  readonly bytes: number;
  readonly compression: ReadonlyArray<'meshopt' | 'draco' | 'ktx2'>;
  /** Names of the nodes found in the model (ROOM_*, POI_*, BUILDING_*, …). */
  readonly nodeNames: readonly string[];
}

export interface SceneModelPort {
  /** Only ready models of that tenant. */
  find(tenantId: TenantId, assetId: string): Promise<SceneModelInfo | null>;
}
