import { DomainValidationError } from '../../../shared/kernel/index.js';
import type { Resort } from '../domain/resort.js';
import type { SceneManifestDto } from './dto.js';

/** Version of C5 (contracts/scene/scene-manifest.schema.json) this mapper produces. */
export const SCENE_MANIFEST_SCHEMA_VERSION = '1.1.0';

/** Builds the C5 manifest. Refuses unpublishable resorts (rooms without 3D node or 2D shape). */
export function toSceneManifest(resort: Resort): SceneManifestDto {
  const issues = resort.publicationIssues();
  if (issues.length > 0) throw new DomainValidationError(issues);
  const scene = resort.scene.props;
  return {
    schemaVersion: SCENE_MANIFEST_SCHEMA_VERSION,
    resortId: resort.id,
    resortSlug: resort.slug,
    assets: {
      model: { url: scene.model.url, format: scene.model.format, compression: [...scene.model.compression], ...(scene.model.bytes === undefined ? {} : { bytes: scene.model.bytes }) },
      lods: scene.lods.map((l) => ({ level: l.level, url: l.url })),
    },
    camera: {
      home: resort.scene.home.toJSON(),
      limits: { ...scene.camera.limits },
    },
    pois: resort.pois.map((p) => ({ id: p.id, type: p.type, label: p.label.toJSON(), nodeName: p.nodeName, viewpoint: p.viewpoint.toJSON() })),
    buildings: resort.buildings.map((b) => ({
      id: b.id,
      label: b.label,
      ...(b.nodeName ? { nodeName: b.nodeName } : {}),
      floors: b.floors.map((f) => ({ id: f.id, level: f.level, plan2d: { url: f.plan2dUrl } })),
    })),
    rooms: resort.rooms.map((r) => ({
      roomId: r.id,
      number: r.number,
      categoryId: r.categoryId,
      floorId: r.floorId,
      view: r.view,
      nodeName: r.scene!.nodeName,
      plan2dShapeId: r.scene!.plan2dShapeId,
      walkingMinutes: Object.fromEntries([...r.walkingMinutes].map(([poi, d]) => [poi, d.minutes])),
    })),
  };
}
