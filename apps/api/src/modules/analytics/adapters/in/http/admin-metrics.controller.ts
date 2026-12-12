import { Controller, Get, Inject, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import type { AdminPrincipal } from '../../../../../shared/auth/admin-auth.js';
import { AdminOnly, Principal } from '../../../../../shared/http/admin-guard.js';
import { DomainValidationError } from '../../../../../shared/kernel/index.js';
import { GetFunnelMetrics, type FunnelMetrics } from '../../../application/get-funnel-metrics.js';

/** Panel: aggregated funnel (C4 `adminGetFunnelMetrics`). Only the token's tenant; any `tenantId` query is ignored. */
@Controller('admin/v1/metrics')
export class AdminMetricsController {
  constructor(@Inject(GetFunnelMetrics) private readonly funnel: GetFunnelMetrics) {}

  @Get('funnel')
  @AdminOnly('owner', 'manager', 'internal')
  get(@Principal() who: AdminPrincipal, @Query('from') from: unknown, @Query('to') to: unknown, @Res({ passthrough: true }) res: Response): Promise<FunnelMetrics> {
    res.setHeader('Cache-Control', 'no-store');
    const missing = [['from', from], ['to', to]].filter(([, v]) => typeof v !== 'string').map(([k]) => ({ code: 'FIELD_REQUIRED', message: `Parâmetro obrigatório: "${k}".`, pointer: `/${k}` }));
    if (missing.length > 0) throw new DomainValidationError(missing);
    return this.funnel.execute(who.tenantId, from as string, to as string);
  }
}
