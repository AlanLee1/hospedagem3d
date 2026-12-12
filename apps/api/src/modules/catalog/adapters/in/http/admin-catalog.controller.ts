import { Body, Controller, Get, HttpCode, Inject, Param, Post, Put, Res } from '@nestjs/common';
import type { Response } from 'express';
import { NotFoundError } from '../../../../../shared/application/errors.js';
import type { AdminPrincipal } from '../../../../../shared/auth/admin-auth.js';
import { AdminOnly, Principal } from '../../../../../shared/http/admin-guard.js';
import { parseBody, t, type Shape } from '../../../../../shared/http/shape.js';
import { isUuid, type Language } from '../../../../../shared/kernel/index.js';
import type { CatalogView } from '../../../application/admin-catalog.js';
import { GetCatalog } from '../../../application/admin-catalog.js';
import { GetResortSettings, UpdateResortSettings, type ResortSettingsView } from '../../../application/admin-resort.js';
import { MapRoomToSceneNode, type SceneMappingInput } from '../../../application/map-room-to-scene-node.js';
import { PublishManifest, ValidateManifest, type ManifestValidationReport } from '../../../application/publish-manifest.js';
import { SelectSceneModel } from '../../../application/select-scene-model.js';
import { UpsertResortCatalog, type CatalogInput } from '../../../application/upsert-resort-catalog.js';

const LOCALIZED = t.object({ 'pt-BR': t.string(2000), es: t.string(2000), en: t.string(2000) }, ['pt-BR'], true);
const VEC3 = t.array(t.number(), 3);

const SETTINGS_SHAPE = t.object(
  {
    name: t.string(200),
    location: t.object({ city: t.string(200), state: t.string(200), country: t.string(2) }, ['city', 'state', 'country']),
    timezone: t.string(100),
    defaultLanguage: t.string(10),
    languages: t.array(t.string(10), 3),
  },
  ['name', 'location', 'timezone', 'defaultLanguage', 'languages'],
);

const CATALOG_SHAPE: Shape = t.object(
  {
    buildings: t.array(
      t.object(
        { id: t.string(63), label: t.string(200), nodeName: t.string(100), floors: t.array(t.object({ id: t.string(63), level: t.integer() }, ['id', 'level']), 100) },
        ['id', 'label', 'floors'],
      ),
      100,
    ),
    categories: t.array(
      t.object(
        {
          id: t.string(40), code: t.string(63), name: LOCALIZED, description: LOCALIZED, areaM2: t.number(), view: t.string(20), maxAdults: t.integer(), maxChildren: t.integer(),
          maxGuests: t.integer(), boardTypes: t.array(t.string(20), 10), accessible: t.boolean(),
        },
        ['id', 'code', 'name', 'description', 'areaM2', 'view', 'maxAdults', 'maxChildren', 'maxGuests', 'boardTypes', 'accessible'],
      ),
      100,
    ),
    rooms: t.array(
      t.object(
        {
          id: t.string(40), number: t.string(40), categoryId: t.string(40), floorId: t.string(63), view: t.string(20), accessible: t.boolean(), petFriendly: t.boolean(),
          walkingMinutes: t.record(t.number()),
        },
        ['number', 'categoryId', 'floorId', 'view'],
      ),
      2000,
    ),
    pois: t.array(
      t.object(
        { id: t.string(63), type: t.string(30), label: LOCALIZED, nodeName: t.string(100), viewpoint: t.object({ position: VEC3, target: VEC3 }, ['position', 'target']) },
        ['id', 'type', 'label', 'nodeName', 'viewpoint'],
      ),
      200,
    ),
  },
  ['buildings', 'categories', 'rooms', 'pois'],
);

const noStore = (res: Response) => res.setHeader('Cache-Control', 'no-store');
const roomIdOrNotFound = (id: string) => {
  if (!isUuid(id)) throw new NotFoundError('Room', id);
  return id;
};

/** Panel: resort data, catalog draft, scene mapping and manifest publication (C4). */
@Controller('admin/v1')
export class AdminCatalogController {
  constructor(
    @Inject(GetResortSettings) private readonly getResort: GetResortSettings,
    @Inject(UpdateResortSettings) private readonly updateResort: UpdateResortSettings,
    @Inject(GetCatalog) private readonly getCatalog: GetCatalog,
    @Inject(UpsertResortCatalog) private readonly upsertCatalog: UpsertResortCatalog,
    @Inject(MapRoomToSceneNode) private readonly mapRoom: MapRoomToSceneNode,
    @Inject(SelectSceneModel) private readonly selectModel: SelectSceneModel,
    @Inject(ValidateManifest) private readonly validate: ValidateManifest,
    @Inject(PublishManifest) private readonly publish: PublishManifest,
  ) {}

  @Get('resort')
  @AdminOnly('owner', 'manager', 'operator', 'internal')
  getSettings(@Principal() who: AdminPrincipal, @Res({ passthrough: true }) res: Response): Promise<ResortSettingsView> {
    noStore(res);
    return this.getResort.execute(who.tenantId);
  }

  @Put('resort')
  @AdminOnly('owner', 'manager', 'internal')
  putSettings(@Principal() who: AdminPrincipal, @Body() body: unknown, @Res({ passthrough: true }) res: Response): Promise<ResortSettingsView> {
    noStore(res);
    const input = parseBody<{ name: string; location: { city: string; state: string; country: string }; timezone: string; defaultLanguage: Language; languages: Language[] }>(SETTINGS_SHAPE, body);
    return this.updateResort.execute(who.tenantId, input);
  }

  @Get('catalog')
  @AdminOnly('owner', 'manager', 'operator', 'internal')
  getCatalogDraft(@Principal() who: AdminPrincipal, @Res({ passthrough: true }) res: Response): Promise<CatalogView> {
    noStore(res);
    return this.getCatalog.execute(who.tenantId);
  }

  @Put('catalog')
  @AdminOnly('owner', 'manager', 'internal')
  putCatalog(@Principal() who: AdminPrincipal, @Body() body: unknown, @Res({ passthrough: true }) res: Response): Promise<CatalogView> {
    noStore(res);
    return this.upsertCatalog.execute(who.tenantId, parseBody<CatalogInput>(CATALOG_SHAPE, body));
  }

  @Put('rooms/:roomId/scene-mapping')
  @AdminOnly('owner', 'manager', 'operator', 'internal')
  @HttpCode(204)
  async putMapping(@Principal() who: AdminPrincipal, @Param('roomId') roomId: string, @Body() body: unknown): Promise<void> {
    const mapping = parseBody<SceneMappingInput>(t.object({ nodeName: t.string(100), plan2dShapeId: t.string(100) }, ['nodeName', 'plan2dShapeId']), body);
    await this.mapRoom.execute(who.tenantId, roomIdOrNotFound(roomId), mapping);
  }

  @Put('scene-model')
  @AdminOnly('owner', 'manager', 'internal')
  putSceneModel(@Principal() who: AdminPrincipal, @Body() body: unknown): Promise<{ assetId: string }> {
    const { assetId } = parseBody<{ assetId: string }>(t.object({ assetId: t.string(40) }, ['assetId']), body);
    if (!isUuid(assetId)) throw new NotFoundError('ModelAsset', assetId);
    return this.selectModel.execute(who.tenantId, assetId);
  }

  @Post('scene-manifest/validation')
  @AdminOnly('owner', 'manager', 'operator', 'internal')
  @HttpCode(200)
  validateManifest(@Principal() who: AdminPrincipal, @Res({ passthrough: true }) res: Response): Promise<ManifestValidationReport> {
    noStore(res);
    return this.validate.execute(who.tenantId);
  }

  @Post('scene-manifest/publication')
  @AdminOnly('owner', 'manager', 'internal')
  @HttpCode(201)
  async publishManifest(@Principal() who: AdminPrincipal, @Res({ passthrough: true }) res: Response): Promise<{ etag: string; publishedAt: string }> {
    noStore(res);
    const done = await this.publish.execute(who.tenantId, who.subject);
    return { etag: done.etag, publishedAt: done.publishedAt.toISOString() };
  }
}
