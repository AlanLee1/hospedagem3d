import type { AvailabilitySearchResult, RoomCategory, SceneManifest } from '@resort3d/api-client';

const room = (number: string, floorId: string, categoryId: string, walkingMinutes: Record<string, number> = {}) => ({
  roomId: `id-${number}`,
  number,
  categoryId,
  floorId,
  nodeName: `ROOM_${number.replace('-', '_')}`,
  plan2dShapeId: `room-${number}`,
  walkingMinutes,
});

export const CAT_A = '00000000-0000-4000-8000-00000000000a';
export const CAT_B = '00000000-0000-4000-8000-00000000000b';

export const manifest: SceneManifest = {
  schemaVersion: '0.1.0',
  resortId: '00000000-0000-4000-8000-000000000001',
  resortSlug: 'tiny',
  assets: { model: { url: '/m.glb', format: 'glTF-binary' } },
  camera: { home: { position: [0, 10, 10], target: [0, 0, 0] }, limits: { minDistance: 1, maxDistance: 50, minPolar: 0.2, maxPolar: 1.3 } },
  pois: [],
  buildings: [
    { id: 'a', label: 'Bloco A', floors: [{ id: 'a-f2', level: 2, plan2d: { url: '/a2.svg' } }, { id: 'a-f1', level: 1, plan2d: { url: '/a1.svg' } }] },
    { id: 'b', label: 'Bloco B', floors: [{ id: 'b-f1', level: 1, plan2d: { url: '/b1.svg' } }] },
  ],
  rooms: [
    room('B-101', 'b-f1', CAT_B, { spa: 1 }),
    room('A-110', 'a-f1', CAT_A, { spa: 4 }),
    room('A-102', 'a-f1', CAT_A),
    room('A-201', 'a-f2', CAT_B),
  ],
};

export const roomIds = manifest.rooms.map((r) => r.roomId);

export const category = (id: string, name: string): RoomCategory => ({
  id, code: name.toLowerCase(), name, description: '', areaM2: 30, view: 'lake', maxAdults: 2, maxChildren: 2, maxGuests: 4, boardTypes: ['breakfast'], accessible: false,
});

export const availability: AvailabilitySearchResult = {
  resortId: manifest.resortId,
  checkIn: '2027-01-10',
  checkOut: '2027-01-14',
  nights: 4,
  occupancy: { adults: 2, childrenAges: [] },
  currency: 'BRL',
  stale: false,
  quotedAt: '2026-12-07T22:00:00.000Z',
  nearThresholdMinutes: 3,
  categories: [
    { categoryId: CAT_A, available: true, availableRooms: 2, matchingRooms: 1, offers: [], fromNightly: { amount: 90000, currency: 'BRL' }, fromTotal: { amount: 360000, currency: 'BRL' } },
    { categoryId: CAT_B, available: true, availableRooms: 1, matchingRooms: 1, offers: [], fromNightly: { amount: 70000, currency: 'BRL' }, fromTotal: { amount: 280000, currency: 'BRL' } },
  ],
  rooms: [
    { roomId: 'id-A-102', number: 'A-102', categoryId: CAT_A, available: true, matchesFilters: true, exactRoomSelectable: true },
    { roomId: 'id-A-110', number: 'A-110', categoryId: CAT_A, available: true, matchesFilters: false, exactRoomSelectable: true },
    { roomId: 'id-B-101', number: 'B-101', categoryId: CAT_B, available: false, matchesFilters: true, exactRoomSelectable: false },
    { roomId: 'id-A-201', number: 'A-201', categoryId: CAT_B, available: true, matchesFilters: true, exactRoomSelectable: true },
  ],
};
