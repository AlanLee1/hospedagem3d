import { walkingMinutes, type PoiPlacement } from './geometry.js';
import { seedIds } from './stable-id.js';
import type { SeedCategory, SeedResort, SeedRoom, SeedTenant, Vec3 } from './types.js';

/**
 * Second tenant, only for isolation tests. On purpose it reuses room numbers A-101 to A-112
 * and the category name "Standard Jardim" from resort-demo, so a cross-tenant leak is visible.
 */
const SLUG = 'resort-teste';
const TENANT_ID = '00000000-0000-4000-8000-000000000002'; // same id as the C1 bad-contrast example
const ASSETS = `/assets/${SLUG}`;
const cat = (code: string) => seedIds.category(SLUG, code);

export const resortTesteTenant: SeedTenant = {
  id: TENANT_ID,
  slug: SLUG,
  name: 'Resort Teste',
  status: 'active',
  hosts: [`${SLUG}.localhost`],
  theme: {
    tenantId: TENANT_ID,
    version: 1,
    brand: { primary: '#7FD1B9', accent: '#E9B949' },
    font: { display: 'Fraunces', body: 'Manrope' },
    logo: { url: `http://${SLUG}.localhost/assets/logo.svg`, alt: 'Resort Teste' },
    radius: { scale: 1.5 },
  },
  panelUsers: [{ email: 'gestor@resort-teste.example.test', role: 'manager' }],
};

const categories: SeedCategory[] = [
  {
    id: cat('standard-jardim'), code: 'standard-jardim', view: 'garden', areaM2: 22,
    maxAdults: 2, maxChildren: 2, maxGuests: 3, boardTypes: ['breakfast'], accessible: false,
    name: { 'pt-BR': 'Standard Jardim', es: 'Estándar Jardín', en: 'Standard Garden' },
    description: { 'pt-BR': 'Quarto simples do Resort Teste.', es: 'Habitación simple del Resort Teste.', en: 'Simple room at Resort Teste.' },
  },
  {
    id: cat('chale-bosque'), code: 'chale-bosque', view: 'forest', areaM2: 40,
    maxAdults: 4, maxChildren: 3, maxGuests: 5, boardTypes: ['breakfast', 'half-board'], accessible: false,
    name: { 'pt-BR': 'Chalé Bosque', es: 'Chalet Bosque', en: 'Forest Chalet' },
    description: { 'pt-BR': 'Chalé no meio do bosque.', es: 'Chalet en medio del bosque.', en: 'Chalet in the woods.' },
  },
];

const placements: PoiPlacement[] = [
  { ground: [0, 0, 30], poi: { id: 'reception', type: 'reception', nodeName: 'POI_Reception', label: { 'pt-BR': 'Recepção', es: 'Recepción', en: 'Reception' }, viewpoint: { position: [0, 20, 60], target: [0, 0, 30] } } },
  { ground: [30, 0, 10], poi: { id: 'main-pool', type: 'pool', nodeName: 'POI_MainPool', label: { 'pt-BR': 'Piscina', es: 'Piscina', en: 'Pool' }, viewpoint: { position: [30, 20, 40], target: [30, 0, 10] } } },
];

const centre: Vec3 = [0, 0, 0];
const rooms: SeedRoom[] = Array.from({ length: 12 }, (_, i) => {
  const pos = i + 1;
  const number = `A-1${String(pos).padStart(2, '0')}`;
  const chalet = pos > 8;
  const category = chalet ? categories[1]! : categories[0]!;
  return {
    id: seedIds.room(SLUG, number),
    number,
    categoryId: category.id,
    buildingId: 'a',
    floorId: 'a-f1',
    floorLevel: 1,
    view: chalet ? 'forest' : 'garden',
    accessible: false,
    petFriendly: chalet,
    nodeName: `ROOM_${number.replace('-', '_')}`,
    plan2dShapeId: `room-${number}`,
    walkingMinutes: walkingMinutes([(pos - 6.5) * 5, 0, 0], centre, 1, placements),
  } satisfies SeedRoom;
});

export const resortTeste: SeedResort = {
  id: seedIds.resort(SLUG),
  tenantId: TENANT_ID,
  slug: SLUG,
  name: 'Resort Teste',
  location: { city: 'Bonito', state: 'MS', country: 'BR' },
  timezone: 'America/Campo_Grande',
  defaultLanguage: 'pt-BR',
  languages: ['pt-BR', 'es', 'en'],
  currency: 'BRL',
  scene: {
    model: { url: `${ASSETS}/models/resort.glb`, format: 'glTF-binary', compression: ['meshopt'] },
    lods: [],
    camera: {
      home: { position: [0, 60, 90], target: [0, 0, 0] },
      limits: { minDistance: 15, maxDistance: 200, minPolar: 0.2, maxPolar: 1.3 },
    },
  },
  buildings: [{ id: 'a', label: 'Bloco A', nodeName: 'BUILDING_A', floors: [{ id: 'a-f1', level: 1, plan2dUrl: `${ASSETS}/plans/a-f1.svg` }] }],
  pois: placements.map((p) => p.poi),
  categories,
  rooms,
  exactRoomPolicy: { active: false, feeAmount: null },
  fakeEngine: {
    capabilities: { exactRoomSupported: false, childAgesSupported: true, boardTypesSupported: true },
    occupancyPercent: 40,
    checkoutBaseUrl: 'https://checkout.fake-engine.invalid/resort-teste',
    rates: {
      [cat('standard-jardim')]: { baseNightly: 39000, extraAdultNightly: 12000, childNightly: 6000, boardSupplement: {} },
      [cat('chale-bosque')]: { baseNightly: 99000, extraAdultNightly: 15000, childNightly: 8000, boardSupplement: { 'half-board': 7000 } },
    },
  },
};
