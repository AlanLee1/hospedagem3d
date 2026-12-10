import { Controller, Get, Headers, Inject, Param, Res } from '@nestjs/common';
import type { Response } from 'express';
import { negotiateLanguage } from '../../../../../shared/http/language.js';
import type { PublicResortDto, RoomDetailDto, SceneManifestDto } from '../../../application/dto.js';
import { GetPublicResort } from '../../../application/get-public-resort.js';
import { GetRoomDetail } from '../../../application/get-room-detail.js';
import { GetSceneManifest } from '../../../application/get-scene-manifest.js';

/** Thin adapter: maps HTTP to use cases. Errors become Problem Details in the global filter. */
@Controller('v1/resorts')
export class ResortsController {
  constructor(
    @Inject(GetPublicResort) private readonly getPublicResort: GetPublicResort,
    @Inject(GetSceneManifest) private readonly getSceneManifest: GetSceneManifest,
    @Inject(GetRoomDetail) private readonly getRoomDetail: GetRoomDetail,
  ) {}

  @Get(':slug')
  async getResort(
    @Param('slug') slug: string,
    @Headers('accept-language') acceptLanguage: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ): Promise<PublicResortDto> {
    const { resort, language } = await this.getPublicResort.execute(slug, negotiateLanguage(acceptLanguage));
    res.setHeader('Content-Language', language);
    res.setHeader('Vary', 'Accept-Language');
    return resort;
  }

  @Get(':slug/rooms/:roomId')
  getRoom(@Param('slug') slug: string, @Param('roomId') roomId: string): Promise<RoomDetailDto> {
    return this.getRoomDetail.execute(slug, roomId);
  }

  @Get(':slug/scene-manifest')
  async getManifest(
    @Param('slug') slug: string,
    @Headers('if-none-match') ifNoneMatch: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ): Promise<SceneManifestDto | undefined> {
    const { manifest, etag } = await this.getSceneManifest.execute(slug);
    res.setHeader('ETag', etag);
    res.setHeader('Cache-Control', 'public, max-age=300');
    if (ifNoneMatch !== undefined && ifNoneMatch.split(',').map((t) => t.trim()).includes(etag)) {
      res.status(304);
      return undefined;
    }
    return manifest;
  }
}
