import { resortDemo, resortDemoTenant } from './resort-demo.js';
import { resortTeste, resortTesteTenant } from './resort-teste.js';
import type { Seed } from './types.js';

export type * from './types.js';
export { seedIds, uuidV5, SEED_NAMESPACE } from './stable-id.js';

/** Single source of the fictional resorts' data (API, fake engine, scene manifest examples, frontend mock). */
export const seed: Seed = {
  tenants: [resortDemoTenant, resortTesteTenant],
  resorts: [resortDemo, resortTeste],
  internalUsers: [{ email: 'equipe@resort3d.example.test', role: 'internal' }],
};
