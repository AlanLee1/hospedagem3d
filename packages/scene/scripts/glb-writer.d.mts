export declare function writeGlb(model: {
  nodes: Array<{ name: string; mesh?: 'room' | 'poi' | 'ground' | 'shell' | 'terrain'; translation: number[]; scale?: number[]; children?: number[] }>;
  colors?: Partial<Record<string, number[]>>;
  terrainSegments?: number;
}): Uint8Array;
export declare function modelFromManifest(manifest: unknown, opts?: { detail?: boolean; terrainSegments?: number }): Uint8Array;
