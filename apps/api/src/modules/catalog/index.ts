/** Public API of the catalog module (used only by the composition root). */
export { GetPublicResort } from './application/get-public-resort.js';
export { GetSceneManifest, type SceneManifestResult } from './application/get-scene-manifest.js';
export { GetRoomDetail } from './application/get-room-detail.js';
export { GetResortInventory } from './application/get-resort-inventory.js';
export { SCENE_MANIFEST_SCHEMA_VERSION, toSceneManifest } from './application/scene-manifest.mapper.js';
export type { ResortInventoryDto, SceneManifestDto, PublicResortDto, RoomDetailDto } from './application/dto.js';
export type { TenantDirectory, TenantInfo, PublicTheme } from './application/ports/tenant-directory.js';
export type { BookingInfoPort, BookingInfo } from './application/ports/booking-info.js';
export type { ContentHasher } from './application/ports/content-hasher.js';
export { InMemoryResortRepository, resortFromSeed } from './adapters/out/memory/in-memory-resort-repository.js';
export { ResortsController } from './adapters/in/http/resorts.controller.js';
export { PostgresResortRepository } from './adapters/out/db/postgres-resort-repository.js';
export { GetFloorPlan, type FloorPlanResult } from './application/get-floor-plan.js';
export { renderFloorPlanSvg } from './application/floor-plan-svg.js';
export { FloorPlansController } from './adapters/in/http/floor-plans.controller.js';
export { GetSharePreview, type SharePreviewDto } from './application/get-share-preview.js';
export { ShareController, SHARE_APP_ORIGIN } from './adapters/in/http/share.controller.js';
