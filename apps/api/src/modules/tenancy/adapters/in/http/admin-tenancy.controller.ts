import { Body, Controller, Get, Inject, Put, Res } from '@nestjs/common';
import type { Response } from 'express';
import type { AdminPrincipal } from '../../../../../shared/auth/admin-auth.js';
import { AdminOnly, Principal } from '../../../../../shared/http/admin-guard.js';
import { parseBody, t } from '../../../../../shared/http/shape.js';
import { GetAdminSession } from '../../../application/get-admin-session.js';
import { GetTheme, UpdateTheme, type ThemeInput, type ThemeResult } from '../../../application/theme-admin.js';

const THEME_SHAPE = t.object(
  {
    brand: t.object({ primary: t.string(16), accent: t.string(16) }, ['primary', 'accent']),
    font: t.object({ display: t.string(200), body: t.string(200) }, ['display', 'body']),
    logo: t.object({ url: t.string(2000), alt: t.string(400) }, ['url', 'alt']),
    radius: t.object({ scale: t.number() }, ['scale']),
  },
  ['brand', 'font', 'logo'],
);

const noStore = (res: Response) => res.setHeader('Cache-Control', 'no-store');

/** Panel: session and theme (C4 `adminGetSession`, `adminGetTheme`, `adminUpdateTheme`). The tenant is always the token's. */
@Controller('admin/v1')
export class AdminTenancyController {
  constructor(
    @Inject(GetAdminSession) private readonly session: GetAdminSession,
    @Inject(GetTheme) private readonly getTheme: GetTheme,
    @Inject(UpdateTheme) private readonly updateTheme: UpdateTheme,
  ) {}

  @Get('me')
  @AdminOnly('owner', 'manager', 'operator', 'internal')
  async me(@Principal() who: AdminPrincipal, @Res({ passthrough: true }) res: Response) {
    noStore(res);
    return { role: who.role, ...(await this.session.execute(who.tenantId)) };
  }

  @Get('theme')
  @AdminOnly('owner', 'manager', 'operator', 'internal')
  async get(@Principal() who: AdminPrincipal, @Res({ passthrough: true }) res: Response): Promise<ThemeResult> {
    noStore(res);
    return this.getTheme.execute(who.tenantId);
  }

  @Put('theme')
  @AdminOnly('owner', 'manager', 'internal')
  put(@Principal() who: AdminPrincipal, @Body() body: unknown, @Res({ passthrough: true }) res: Response): Promise<ThemeResult> {
    noStore(res);
    return this.updateTheme.execute(who.tenantId, parseBody<ThemeInput>(THEME_SHAPE, body));
  }
}
