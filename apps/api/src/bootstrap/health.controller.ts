import { Controller, Get, Inject, Res } from '@nestjs/common';
import type { Response } from 'express';
import type { ReadinessCheck } from './container.js';

export const READINESS_CHECKS = Symbol('READINESS_CHECKS');

interface Health {
  status: 'ok' | 'error';
  checks?: Record<string, { status: 'ok' | 'error'; detail?: string }>;
}

/** C8 probes. Live: the process answers. Ready: every dependency check passes. */
@Controller('health')
export class HealthController {
  constructor(@Inject(READINESS_CHECKS) private readonly checks: readonly ReadinessCheck[]) {}

  @Get('live')
  live(): Health {
    return { status: 'ok' };
  }

  @Get('ready')
  async ready(@Res({ passthrough: true }) res: Response): Promise<Health> {
    const results = await Promise.all(
      this.checks.map(async (c) => {
        try {
          const r = await c.check();
          return [c.name, { status: r.ok ? 'ok' : 'error', ...(r.detail ? { detail: r.detail } : {}) }] as const;
        } catch {
          return [c.name, { status: 'error' as const, detail: 'check failed' }] as const;
        }
      }),
    );
    const ok = results.every(([, r]) => r.status === 'ok');
    res.status(ok ? 200 : 503);
    return { status: ok ? 'ok' : 'error', checks: Object.fromEntries(results) as Health['checks'] };
  }
}
