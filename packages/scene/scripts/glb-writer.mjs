// Minimal glTF 2.0 binary (GLB) writer for synthetic test models (spike F1). No real resort data:
// boxes laid out from the scene manifest, named by the C5 conventions (ROOM_<n>, POI_<Id>, BUILDING_<X>).

/** Unit box centred on the origin: 24 vertices (flat normals), 36 indices. */
function unitBox() {
  const faces = [
    [[1, 0, 0], [[0.5, -0.5, -0.5], [0.5, 0.5, -0.5], [0.5, 0.5, 0.5], [0.5, -0.5, 0.5]]],
    [[-1, 0, 0], [[-0.5, -0.5, 0.5], [-0.5, 0.5, 0.5], [-0.5, 0.5, -0.5], [-0.5, -0.5, -0.5]]],
    [[0, 1, 0], [[-0.5, 0.5, -0.5], [-0.5, 0.5, 0.5], [0.5, 0.5, 0.5], [0.5, 0.5, -0.5]]],
    [[0, -1, 0], [[-0.5, -0.5, 0.5], [-0.5, -0.5, -0.5], [0.5, -0.5, -0.5], [0.5, -0.5, 0.5]]],
    [[0, 0, 1], [[0.5, -0.5, 0.5], [0.5, 0.5, 0.5], [-0.5, 0.5, 0.5], [-0.5, -0.5, 0.5]]],
    [[0, 0, -1], [[-0.5, -0.5, -0.5], [-0.5, 0.5, -0.5], [0.5, 0.5, -0.5], [0.5, -0.5, -0.5]]],
  ];
  const positions = [];
  const normals = [];
  const indices = [];
  faces.forEach(([n, verts], f) => {
    for (const v of verts) {
      positions.push(...v);
      normals.push(...n);
    }
    const o = f * 4;
    indices.push(o, o + 2, o + 1, o, o + 3, o + 2);
  });
  return { positions: new Float32Array(positions), normals: new Float32Array(normals), indices: new Uint16Array(indices) };
}

/** Dense height-field grid (stress geometry for the load-time spike): (segments+1)^2 vertices, uint32 indices. */
function terrain(segments, size) {
  const n = segments + 1;
  const positions = new Float32Array(n * n * 3);
  const normals = new Float32Array(n * n * 3);
  const indices = new Uint32Array(segments * segments * 6);
  const h = (x, z) => 0.6 * Math.sin(x * 0.08) * Math.cos(z * 0.07) + 0.25 * Math.sin(x * 0.31 + z * 0.17);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = (i / segments - 0.5) * size;
      const z = (j / segments - 0.5) * size;
      const k = (j * n + i) * 3;
      positions[k] = x;
      positions[k + 1] = h(x, z) - 1;
      positions[k + 2] = z;
      const dx = h(x + 0.1, z) - h(x - 0.1, z);
      const dz = h(x, z + 0.1) - h(x, z - 0.1);
      const len = Math.hypot(dx, 0.2, dz);
      normals[k] = -dx / len;
      normals[k + 1] = 0.2 / len;
      normals[k + 2] = -dz / len;
    }
  }
  let t = 0;
  for (let j = 0; j < segments; j++) {
    for (let i = 0; i < segments; i++) {
      const a = j * n + i;
      indices.set([a, a + n, a + 1, a + 1, a + n, a + n + 1], t);
      t += 6;
    }
  }
  return { positions, normals, indices, min: [-size / 2, -2, -size / 2], max: [size / 2, 0, size / 2] };
}

/**
 * @param {{ nodes: Array<{ name: string, mesh?: 'room'|'poi'|'ground'|'shell'|'terrain', translation: number[], scale?: number[], children?: number[] }>,
 *           colors?: Partial<Record<string, number[]>>, terrainSegments?: number }} model
 * @returns {Uint8Array}
 */
export function writeGlb(model) {
  const pad4 = (n) => (n + 3) & ~3;
  const geometries = [{ ...unitBox(), min: [-0.5, -0.5, -0.5], max: [0.5, 0.5, 0.5] }];
  if (model.terrainSegments) geometries.push(terrain(model.terrainSegments, 260));
  const parts = [];
  const bufferViews = [];
  const accessors = [];
  let offset = 0;
  const push = (arr, target) => {
    const bytes = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
    parts.push([offset, bytes]);
    bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: bytes.byteLength, target });
    offset = pad4(offset + bytes.byteLength);
    return bufferViews.length - 1;
  };
  const geoAccessors = geometries.map((g) => {
    const count = g.positions.length / 3;
    accessors.push({ bufferView: push(g.positions, 34962), componentType: 5126, count, type: 'VEC3', min: g.min, max: g.max });
    const pos = accessors.length - 1;
    accessors.push({ bufferView: push(g.normals, 34962), componentType: 5126, count, type: 'VEC3' });
    const nrm = accessors.length - 1;
    accessors.push({ bufferView: push(g.indices, 34963), componentType: g.indices instanceof Uint32Array ? 5125 : 5123, count: g.indices.length, type: 'SCALAR' });
    return { pos, nrm, idx: accessors.length - 1 };
  });
  const binLength = pad4(offset);
  const bin = new Uint8Array(binLength);
  for (const [o, bytes] of parts) bin.set(bytes, o);

  const kinds = ['room', 'poi', 'ground', 'shell', 'terrain'];
  const defaults = { room: [0.95, 0.95, 0.93, 1], poi: [0.18, 0.56, 0.64, 1], ground: [0.55, 0.68, 0.5, 1], shell: [0.86, 0.82, 0.74, 1], terrain: [0.42, 0.58, 0.4, 1] };
  const colors = { ...defaults, ...(model.colors ?? {}) };
  const json = {
    asset: { version: '2.0', generator: 'resort3d synthetic test model (F1 spike, no real data)' },
    scene: 0,
    scenes: [{ nodes: model.nodes.map((_, i) => i).filter((i) => !model.nodes.some((n) => n.children?.includes(i))) }],
    nodes: model.nodes.map((n) => ({
      name: n.name,
      ...(n.mesh ? { mesh: kinds.indexOf(n.mesh) } : {}),
      translation: n.translation,
      ...(n.scale ? { scale: n.scale } : {}),
      ...(n.children?.length ? { children: n.children } : {}),
    })),
    meshes: kinds.map((k, i) => {
      const g = geoAccessors[k === 'terrain' && geoAccessors[1] ? 1 : 0];
      return { name: `mesh-${k}`, primitives: [{ attributes: { POSITION: g.pos, NORMAL: g.nrm }, indices: g.idx, material: i }] };
    }),
    materials: kinds.map((k) => ({ name: k, pbrMetallicRoughness: { baseColorFactor: colors[k], metallicFactor: 0, roughnessFactor: 0.9 } })),
    buffers: [{ byteLength: binLength }],
    bufferViews,
    accessors,
  };
  const jsonBytes = new TextEncoder().encode(JSON.stringify(json));
  const jsonLength = pad4(jsonBytes.length);
  const jsonChunk = new Uint8Array(jsonLength).fill(0x20);
  jsonChunk.set(jsonBytes);
  const total = 12 + 8 + jsonLength + 8 + binLength;
  const out = new Uint8Array(total);
  const view = new DataView(out.buffer);
  view.setUint32(0, 0x46546c67, true); // 'glTF'
  view.setUint32(4, 2, true);
  view.setUint32(8, total, true);
  view.setUint32(12, jsonLength, true);
  view.setUint32(16, 0x4e4f534a, true); // 'JSON'
  out.set(jsonChunk, 20);
  view.setUint32(20 + jsonLength, binLength, true);
  view.setUint32(24 + jsonLength, 0x004e4942, true); // 'BIN\0'
  out.set(bin, 28 + jsonLength);
  return out;
}

/** Synthetic layout from a C5 manifest: blocks side by side, 10 rooms per floor in a row, 3.2 m per floor. */
export function modelFromManifest(manifest, { detail = true, terrainSegments = 0 } = {}) {
  const nodes = [];
  const blocks = manifest.buildings.map((b) => b.id);
  const centreX = (i) => (i - (blocks.length - 1) / 2) * 60;
  nodes.push({ name: 'GROUND', mesh: 'ground', translation: [0, -0.1, 0], scale: [Math.max(240, blocks.length * 80), 0.2, 220] });
  manifest.buildings.forEach((b, bi) => {
    const roomsOf = manifest.rooms.filter((r) => b.floors.some((f) => f.id === r.floorId));
    const floors = Math.max(...b.floors.map((f) => f.level)) + 1; // C5: level 0 = ground
    const children = [];
    if (detail) {
      nodes.push({ name: `${b.nodeName ?? `BUILDING_${b.id.toUpperCase()}`}_CORE`, mesh: 'shell', translation: [0, (floors * 3.2) / 2, -4.5], scale: [44, floors * 3.2, 3] });
      children.push(nodes.length - 1);
    }
    for (const room of roomsOf) {
      const floor = b.floors.find((f) => f.id === room.floorId);
      const pos = Number(room.number.split('-')[1].slice(-2));
      nodes.push({ name: room.nodeName, mesh: 'room', translation: [(pos - 5.5) * 4, floor.level * 3.2 + 1.5, 0], scale: [3.6, 2.8, 6] });
      children.push(nodes.length - 1);
    }
    nodes.push({ name: b.nodeName ?? `BUILDING_${b.id.toUpperCase()}`, translation: [centreX(bi), 0, 0], children });
  });
  for (const poi of manifest.pois) {
    const [x, , z] = poi.viewpoint.target;
    nodes.push({ name: poi.nodeName, mesh: 'poi', translation: [x, 0.6, z], scale: [10, 1.2, 10] });
  }
  if (terrainSegments) nodes.push({ name: 'TERRAIN_STRESS', mesh: 'terrain', translation: [0, 0, 0] });
  return writeGlb({ nodes, terrainSegments });
}
