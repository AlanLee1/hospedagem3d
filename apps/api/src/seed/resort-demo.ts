import type { BoardType, ViewType } from '../shared/kernel/index.js';
import { walkingMinutes, type PoiPlacement } from './geometry.js';
import { seedIds } from './stable-id.js';
import type { SeedBuilding, SeedCategory, SeedResort, SeedRoom, SeedTenant, Vec3 } from './types.js';

const SLUG = 'resort-demo';
const TENANT_ID = '00000000-0000-4000-8000-000000000001'; // same id as the C1 example theme
const RESORT_ID = seedIds.resort(SLUG);
const ASSETS = `/assets/${SLUG}`;
const cat = (code: string) => seedIds.category(SLUG, code);

export const resortDemoTenant: SeedTenant = {
  id: TENANT_ID,
  slug: SLUG,
  name: 'Resort Demo',
  status: 'active',
  hosts: [`${SLUG}.localhost`],
  theme: {
    tenantId: TENANT_ID,
    version: 1,
    brand: { primary: '#0E3B2E', accent: '#C8662B' },
    font: { display: 'Fraunces', body: 'Manrope' },
    logo: { url: `${ASSETS}/logo.svg`, alt: 'Resort Demo' },
    radius: { scale: 1 },
  },
  panelUsers: [{ email: 'gestor@resort-demo.example.test', role: 'manager' }],
};

const ALL_BOARDS: BoardType[] = ['breakfast', 'half-board', 'full-board', 'all-inclusive'];

const categories: SeedCategory[] = [
  {
    id: cat('standard-jardim'), code: 'standard-jardim', view: 'garden', areaM2: 24,
    maxAdults: 2, maxChildren: 1, maxGuests: 3, boardTypes: ['breakfast', 'half-board', 'all-inclusive'], accessible: false,
    name: { 'pt-BR': 'Standard Jardim', es: 'Estándar Jardín', en: 'Standard Garden' },
    description: { 'pt-BR': 'Quarto aconchegante com vista para o jardim.', es: 'Habitación acogedora con vista al jardín.', en: 'Cosy room overlooking the garden.' },
  },
  {
    id: cat('superior-piscina'), code: 'superior-piscina', view: 'pool', areaM2: 28,
    maxAdults: 3, maxChildren: 2, maxGuests: 4, boardTypes: ['breakfast', 'half-board', 'all-inclusive'], accessible: false,
    name: { 'pt-BR': 'Superior Piscina', es: 'Superior Piscina', en: 'Superior Pool' },
    description: { 'pt-BR': 'Varanda com vista para a piscina principal.', es: 'Balcón con vista a la piscina principal.', en: 'Balcony overlooking the main pool.' },
  },
  {
    id: cat('luxo-vista-lago'), code: 'luxo-vista-lago', view: 'lake', areaM2: 38,
    maxAdults: 3, maxChildren: 2, maxGuests: 4, boardTypes: ALL_BOARDS, accessible: false,
    name: { 'pt-BR': 'Luxo Vista Lago', es: 'Lujo Vista al Lago', en: 'Deluxe Lake View' },
    description: { 'pt-BR': 'Quarto amplo com varanda voltada para o lago.', es: 'Habitación amplia con balcón frente al lago.', en: 'Spacious room with a lake-facing balcony.' },
  },
  {
    id: cat('familia-conjugado'), code: 'familia-conjugado', view: 'pool', areaM2: 52,
    maxAdults: 4, maxChildren: 4, maxGuests: 6, boardTypes: ALL_BOARDS, accessible: false,
    name: { 'pt-BR': 'Família Conjugado', es: 'Familiar Conectada', en: 'Family Connecting' },
    description: { 'pt-BR': 'Dois ambientes conjugados, ideal para famílias.', es: 'Dos ambientes conectados, ideal para familias.', en: 'Two connecting rooms, ideal for families.' },
  },
  {
    id: cat('suite-master'), code: 'suite-master', view: 'lake', areaM2: 60,
    maxAdults: 2, maxChildren: 2, maxGuests: 4, boardTypes: ALL_BOARDS, accessible: false,
    name: { 'pt-BR': 'Suíte Master', es: 'Suite Máster', en: 'Master Suite' },
    description: { 'pt-BR': 'Suíte com sala, banheira e vista panorâmica do lago.', es: 'Suite con sala, bañera y vista panorámica al lago.', en: 'Suite with lounge, bathtub and panoramic lake view.' },
  },
  {
    id: cat('acessivel-terreo'), code: 'acessivel-terreo', view: 'garden', areaM2: 30,
    maxAdults: 2, maxChildren: 2, maxGuests: 4, boardTypes: ['breakfast', 'half-board', 'all-inclusive'], accessible: true,
    name: { 'pt-BR': 'Acessível Térreo', es: 'Accesible Planta Baja', en: 'Accessible Ground Floor' },
    description: { 'pt-BR': 'Quarto no térreo com banheiro adaptado e acesso sem degraus.', es: 'Habitación en planta baja con baño adaptado y acceso sin escalones.', en: 'Ground-floor room with adapted bathroom and step-free access.' },
  },
];

const placements: PoiPlacement[] = [
  { ground: [0, 0, 70], poi: { id: 'reception', type: 'reception', nodeName: 'POI_Reception', label: { 'pt-BR': 'Recepção', es: 'Recepción', en: 'Reception' }, viewpoint: { position: [0, 25, 110], target: [0, 0, 70] } } },
  { ground: [-30, 0, 35], poi: { id: 'main-pool', type: 'pool', nodeName: 'POI_MainPool', label: { 'pt-BR': 'Piscina principal', es: 'Piscina principal', en: 'Main pool' }, viewpoint: { position: [-30, 30, 80], target: [-30, 0, 35] } } },
  { ground: [45, 0, 50], poi: { id: 'water-park', type: 'water-park', nodeName: 'POI_WaterPark', label: { 'pt-BR': 'Parque aquático', es: 'Parque acuático', en: 'Water park' }, viewpoint: { position: [45, 35, 100], target: [45, 0, 50] } } },
  { ground: [-95, 0, 30], poi: { id: 'thermal-baths', type: 'thermal-baths', nodeName: 'POI_ThermalBaths', label: { 'pt-BR': 'Termas', es: 'Termas', en: 'Thermal baths' }, viewpoint: { position: [-95, 25, 70], target: [-95, 0, 30] } } },
  { ground: [75, 0, -30], poi: { id: 'kids-club', type: 'kids-club', nodeName: 'POI_KidsClub', label: { 'pt-BR': 'Kids club', es: 'Club infantil', en: 'Kids club' }, viewpoint: { position: [75, 25, 10], target: [75, 0, -30] } } },
  { ground: [0, 0, -45], poi: { id: 'restaurant-main', type: 'restaurant', nodeName: 'POI_RestaurantMain', label: { 'pt-BR': 'Restaurante principal', es: 'Restaurante principal', en: 'Main restaurant' }, viewpoint: { position: [0, 25, -5], target: [0, 0, -45] } } },
  { ground: [-85, 0, -40], poi: { id: 'spa', type: 'spa', nodeName: 'POI_Spa', label: { 'pt-BR': 'Spa', es: 'Spa', en: 'Spa' }, viewpoint: { position: [-85, 25, 0], target: [-85, 0, -40] } } },
  { ground: 'perBuilding', poi: { id: 'elevators', type: 'elevator', nodeName: 'POI_Elevators', label: { 'pt-BR': 'Elevadores', es: 'Ascensores', en: 'Lifts' }, viewpoint: { position: [0, 40, 60], target: [0, 0, 0] } } },
];

const BUILDING_CENTRES: Record<string, Vec3> = { A: [-60, 0, 0], B: [0, 0, 0], C: [60, 0, 0] };
/**
 * Floor digit used in room numbers (A-101) and floor ids (a-f1). The C5 `level` is the ordinal
 * `digit − 1`: 0 = ground floor.
 */
const FLOORS = [1, 2, 3, 4];
const levelOf = (floor: number): number => floor - 1;
const ROOMS_PER_FLOOR = 10;
const ROOM_WIDTH_M = 4;

interface RoomRule {
  category: string;
  view: ViewType;
  petFriendly?: boolean;
}

/**
 * Room layout (position 1–10 on each floor):
 * - Ground floor (digit 1) of every block: positions 1–2 are Acessível Térreo (the only accessible rooms).
 * - Block A faces the lake; block B faces the pool; block C faces the garden and the forest.
 * - Pet friendly: A-409, A-410 (lake) and C-103 to C-106 (garden).
 */
function ruleFor(block: string, floor: number, pos: number): RoomRule {
  if (floor === 1 && pos <= 2) return { category: 'acessivel-terreo', view: block === 'B' ? 'pool' : 'garden' };
  if (block === 'A') {
    if (floor === 1) return { category: 'standard-jardim', view: 'garden' };
    if (floor === 4) return pos <= 4 ? { category: 'suite-master', view: 'lake' } : { category: 'luxo-vista-lago', view: 'lake', petFriendly: pos >= 9 };
    return pos <= 8 ? { category: 'luxo-vista-lago', view: 'lake' } : { category: 'familia-conjugado', view: 'lake' };
  }
  if (block === 'B') {
    if (floor === 1) return { category: 'superior-piscina', view: 'pool' };
    return pos <= 8 ? { category: 'superior-piscina', view: 'pool' } : { category: 'familia-conjugado', view: 'pool' };
  }
  if (floor === 1) return { category: 'standard-jardim', view: 'garden', petFriendly: pos >= 3 && pos <= 6 };
  if (pos >= 9) return { category: 'familia-conjugado', view: 'garden' };
  return { category: 'standard-jardim', view: pos <= 5 ? 'forest' : 'garden' };
}

const buildings: SeedBuilding[] = Object.keys(BUILDING_CENTRES).map((block) => ({
  id: block.toLowerCase(),
  label: `Bloco ${block}`,
  nodeName: `BUILDING_${block}`,
  floors: FLOORS.map((floor) => ({
    id: `${block.toLowerCase()}-f${floor}`,
    level: levelOf(floor),
    plan2dUrl: `${ASSETS}/plans/${block.toLowerCase()}-f${floor}.svg`,
  })),
}));

const rooms: SeedRoom[] = Object.entries(BUILDING_CENTRES).flatMap(([block, centre]) =>
  FLOORS.flatMap((floor) =>
    Array.from({ length: ROOMS_PER_FLOOR }, (_, i) => {
      const pos = i + 1;
      const number = `${block}-${floor}${String(pos).padStart(2, '0')}`;
      const rule = ruleFor(block, floor, pos);
      const category = categories.find((c) => c.code === rule.category)!;
      const ground: Vec3 = [centre[0] + (pos - (ROOMS_PER_FLOOR + 1) / 2) * ROOM_WIDTH_M, 0, centre[2]];
      return {
        id: seedIds.room(SLUG, number),
        number,
        categoryId: category.id,
        buildingId: block.toLowerCase(),
        floorId: `${block.toLowerCase()}-f${floor}`,
        floorLevel: levelOf(floor),
        view: rule.view,
        accessible: category.accessible,
        petFriendly: rule.petFriendly ?? false,
        nodeName: `ROOM_${number.replace('-', '_')}`,
        plan2dShapeId: `room-${number}`,
        walkingMinutes: walkingMinutes(ground, centre, levelOf(floor), placements),
      } satisfies SeedRoom;
    }),
  ),
);

export const resortDemo: SeedResort = {
  id: RESORT_ID,
  tenantId: TENANT_ID,
  slug: SLUG,
  name: 'Resort Demo',
  location: { city: 'Foz do Iguaçu', state: 'PR', country: 'BR' },
  timezone: 'America/Sao_Paulo',
  defaultLanguage: 'pt-BR',
  languages: ['pt-BR', 'es', 'en'],
  currency: 'BRL',
  scene: {
    model: { url: `${ASSETS}/models/resort.glb`, format: 'glTF-binary', compression: ['meshopt', 'ktx2'] },
    lods: [
      { level: 0, url: `${ASSETS}/models/resort-lod0.glb` },
      { level: 1, url: `${ASSETS}/models/resort-lod1.glb` },
    ],
    camera: {
      home: { position: [0, 120, 200], target: [0, 0, 0] },
      limits: { minDistance: 20, maxDistance: 400, minPolar: 0.2, maxPolar: 1.3 },
    },
  },
  buildings,
  pois: placements.map((p) => p.poi),
  categories,
  rooms,
  exactRoomPolicy: { active: true, feeAmount: 15000 },
  fakeEngine: {
    capabilities: { exactRoomSupported: true, childAgesSupported: true, boardTypesSupported: true },
    occupancyPercent: 25,
    checkoutBaseUrl: 'https://checkout.fake-engine.invalid/resort-demo',
    // Illustrative prices in cents ([A_PREENCHER] with the pilot's real rates).
    rates: {
      [cat('standard-jardim')]: { baseNightly: 69000, extraAdultNightly: 18000, childNightly: 9000, boardSupplement: { 'half-board': 9000, 'all-inclusive': 24000 } },
      [cat('superior-piscina')]: { baseNightly: 89000, extraAdultNightly: 22000, childNightly: 11000, boardSupplement: { 'half-board': 9000, 'all-inclusive': 24000 } },
      [cat('luxo-vista-lago')]: { baseNightly: 119000, extraAdultNightly: 26000, childNightly: 13000, boardSupplement: { 'half-board': 9000, 'full-board': 16000, 'all-inclusive': 24000 } },
      [cat('familia-conjugado')]: { baseNightly: 149000, extraAdultNightly: 24000, childNightly: 12000, boardSupplement: { 'half-board': 9000, 'full-board': 16000, 'all-inclusive': 24000 } },
      [cat('suite-master')]: { baseNightly: 219000, extraAdultNightly: 32000, childNightly: 16000, boardSupplement: { 'half-board': 9000, 'full-board': 16000, 'all-inclusive': 24000 } },
      [cat('acessivel-terreo')]: { baseNightly: 79000, extraAdultNightly: 18000, childNightly: 9000, boardSupplement: { 'half-board': 9000, 'all-inclusive': 24000 } },
    },
  },
};
