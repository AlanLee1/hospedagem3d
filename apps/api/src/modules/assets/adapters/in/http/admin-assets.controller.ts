import { Body, Controller, HttpCode, Inject, Param, Post, Res } from '@nestjs/common';
import type { Response } from 'express';
import { NotFoundError } from '../../../../../shared/application/errors.js';
import type { AdminPrincipal } from '../../../../../shared/auth/admin-auth.js';
import { AdminOnly, Principal } from '../../../../../shared/http/admin-guard.js';
import { parseBody, t } from '../../../../../shared/http/shape.js';
import { isUuid } from '../../../../../shared/kernel/index.js';
import { CompleteModelUpload, CreateModelUploadUrl, type ModelAssetView } from '../../../application/model-upload-admin.js';

/** Panel: 3D model upload by pre-signed URL (C4). */
@Controller('admin/v1/assets')
export class AdminAssetsController {
  constructor(
    @Inject(CreateModelUploadUrl) private readonly createUrl: CreateModelUploadUrl,
    @Inject(CompleteModelUpload) private readonly complete: CompleteModelUpload,
  ) {}

  @Post('model-upload-url')
  @AdminOnly('owner', 'manager', 'internal')
  @HttpCode(201)
  async uploadUrl(@Principal() who: AdminPrincipal, @Body() body: unknown, @Res({ passthrough: true }) res: Response) {
    res.setHeader('Cache-Control', 'no-store');
    const input = parseBody<{ fileName: string; bytes: number; format: string }>(t.object({ fileName: t.string(200), bytes: t.integer(), format: t.string(20) }, ['fileName', 'bytes', 'format']), body);
    const result = await this.createUrl.execute(who.tenantId, input);
    return { uploadUrl: result.uploadUrl, expiresAt: result.expiresAt.toISOString(), assetId: result.assetId };
  }

  @Post(':assetId/completion')
  @AdminOnly('owner', 'manager', 'internal')
  @HttpCode(200)
  completion(@Principal() who: AdminPrincipal, @Param('assetId') assetId: string, @Res({ passthrough: true }) res: Response): Promise<ModelAssetView> {
    res.setHeader('Cache-Control', 'no-store');
    if (!isUuid(assetId)) throw new NotFoundError('ModelAsset', assetId);
    return this.complete.execute(who.tenantId, assetId);
  }
}
