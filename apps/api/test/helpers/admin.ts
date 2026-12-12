import request from 'supertest';
import { seed } from '../../src/seed/index.js';
import type { AdminRole } from '../../src/shared/auth/admin-auth.js';
import { startTestApp, type TestApp } from './app.js';

export const [DEMO_SEED, TESTE_SEED] = seed.resorts as [(typeof seed.resorts)[number], (typeof seed.resorts)[number]];

export interface AdminCtx {
  readonly app: TestApp;
  /** Bearer token of a seed tenant. */
  token(slug: 'resort-demo' | 'resort-teste', role?: AdminRole): string;
  call(method: 'get' | 'put' | 'post', path: string, token: string | null, body?: unknown): request.Test;
}

export function adminCtx(app: TestApp): AdminCtx {
  const tenants = new Map(seed.tenants.map((t) => [t.slug, t.id]));
  return {
    app,
    token: (slug, role = 'owner') => app.container.services.devTokens!.issue({ tenantId: tenants.get(slug)!, role, subject: `test:${role}` }).token,
    call(method, path, token, body) {
      let req = request(app.server)[method](path);
      if (token) req = req.set('Authorization', `Bearer ${token}`);
      return body === undefined ? req : req.send(body as object);
    },
  };
}

export async function startAdminApp(env: Record<string, string> = {}): Promise<AdminCtx> {
  return adminCtx(await startTestApp({ ADMIN_AUTH_DEV: 'enabled', ...env }));
}

/** A tiny valid .glb: JSON chunk with the given node names. */
export function buildGlb(nodeNames: string[], extensionsUsed: string[] = []): Uint8Array {
  const json = Buffer.from(JSON.stringify({ asset: { version: '2.0' }, nodes: nodeNames.map((name) => ({ name })), ...(extensionsUsed.length ? { extensionsUsed } : {}) }));
  const padded = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 0x20)]);
  const header = Buffer.alloc(20);
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(20 + padded.length, 8);
  header.writeUInt32LE(padded.length, 12);
  header.writeUInt32LE(0x4e4f534a, 16);
  return new Uint8Array(Buffer.concat([header, padded]));
}

/** Node names ROOM_<n> of a seed resort. */
export const roomNodes = (r: (typeof seed.resorts)[number]) => r.rooms.map((x) => x.nodeName);
