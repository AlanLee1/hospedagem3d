import { afterAll, beforeAll } from 'vitest';
import { defineAdminIsolation } from '../helpers/admin-isolation.suite.js';
import { startAdminApp, type AdminCtx } from '../helpers/admin.js';

let ctx: AdminCtx;
beforeAll(async () => {
  ctx = await startAdminApp();
});
afterAll(async () => {
  await ctx.app.app.close();
});

defineAdminIsolation(() => ctx);
