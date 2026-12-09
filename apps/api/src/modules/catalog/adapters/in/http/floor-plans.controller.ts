import { Controller, Get, Headers, Inject, Param, Res } from '@nestjs/common';
import type { Response } from 'express';
import { GetFloorPlan } from '../../../application/get-floor-plan.js';

/** Static-looking asset route: the relative `plan2d.url` of the scene manifest (C5). */
@Controller('assets')
export class FloorPlansController {
  constructor(@Inject(GetFloorPlan) private readonly getFloorPlan: GetFloorPlan) {}

  @Get(':slug/plans/:file')
  async plan(
    @Param('slug') slug: string,
    @Param('file') file: string,
    @Headers('if-none-match') ifNoneMatch: string | undefined,
    @Res() res: Response,
  ): Promise<void> {
    const { svg, etag } = await this.getFloorPlan.execute(slug, `/assets/${slug}/plans/${file}`);
    res.setHeader('ETag', etag);
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    if (ifNoneMatch?.split(',').some((t) => t.trim() === etag)) {
      res.status(304).end();
      return;
    }
    res.type('image/svg+xml').send(svg);
  }
}
