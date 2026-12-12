import { Body, Controller, Get, Inject, Put, Res } from '@nestjs/common';
import type { Response } from 'express';
import type { AdminPrincipal } from '../../../../../shared/auth/admin-auth.js';
import { AdminOnly, Principal } from '../../../../../shared/http/admin-guard.js';
import { parseBody, t } from '../../../../../shared/http/shape.js';
import { ConfigureBookingEngine, GetBookingEngine, GetExactRoomPolicyView, SetExactRoomPolicy, type BookingEngineView, type ExactRoomPolicyView } from '../../../application/booking-engine-admin.js';

const noStore = (res: Response) => res.setHeader('Cache-Control', 'no-store');

const present = (v: BookingEngineView) => ({ ...v, updatedAt: v.updatedAt ? v.updatedAt.toISOString() : null });

/** Panel: booking engine connection and exact-room rule (C4). */
@Controller('admin/v1')
export class AdminBookingController {
  constructor(
    @Inject(GetBookingEngine) private readonly getEngine: GetBookingEngine,
    @Inject(ConfigureBookingEngine) private readonly configureEngine: ConfigureBookingEngine,
    @Inject(GetExactRoomPolicyView) private readonly getPolicy: GetExactRoomPolicyView,
    @Inject(SetExactRoomPolicy) private readonly setPolicy: SetExactRoomPolicy,
  ) {}

  @Get('booking-engine')
  @AdminOnly('owner', 'manager', 'operator', 'internal')
  async engine(@Principal() who: AdminPrincipal, @Res({ passthrough: true }) res: Response) {
    noStore(res);
    return present(await this.getEngine.execute(who.tenantId));
  }

  @Put('booking-engine')
  @AdminOnly('owner', 'internal')
  async configure(@Principal() who: AdminPrincipal, @Body() body: unknown, @Res({ passthrough: true }) res: Response) {
    noStore(res);
    const input = parseBody<{ provider: string; settings: Record<string, unknown>; credentials?: Record<string, string> }>(
      t.object({ provider: t.string(30), settings: t.record(t.any()), credentials: t.record(t.string(2000)) }, ['provider', 'settings']),
      body,
    );
    return present(await this.configureEngine.execute(who.tenantId, input));
  }

  @Get('exact-room-policy')
  @AdminOnly('owner', 'manager', 'operator', 'internal')
  policy(@Principal() who: AdminPrincipal, @Res({ passthrough: true }) res: Response): Promise<ExactRoomPolicyView> {
    noStore(res);
    return this.getPolicy.execute(who.tenantId);
  }

  @Put('exact-room-policy')
  @AdminOnly('owner', 'manager', 'internal')
  putPolicy(@Principal() who: AdminPrincipal, @Body() body: unknown, @Res({ passthrough: true }) res: Response): Promise<ExactRoomPolicyView> {
    noStore(res);
    return this.setPolicy.execute(who.tenantId, parseBody<{ active: boolean; feeAmount?: number }>(t.object({ active: t.boolean(), feeAmount: t.integer() }, ['active']), body));
  }
}
