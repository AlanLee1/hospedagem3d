import { useLayoutEffect, useRef } from 'react';
import type { SceneManifest } from '@resort3d/api-client';
import { floorById, roomsInOrder, type RoomStateMap } from '@resort3d/domain';
import { accessibleName, type FocusTarget, type Plan2DOptions, type SceneLabel, type SceneLabelHost } from '@resort3d/scene';
import { useI18n } from '../../app/i18n';
import { poiLabel } from './PlaceChips';

/** Block the camera is looking at, from its last destination; null in the overview or on a POI. */
export function focusedBuilding(manifest: SceneManifest, target: FocusTarget | undefined): string | null {
  if (target?.kind === 'building') return target.id;
  if (target?.kind === 'floor') return floorById(manifest, target.id)?.buildingId ?? null;
  if (target?.kind === 'room') {
    const room = manifest.rooms.find((r) => r.roomId === target.id);
    return room ? (floorById(manifest, room.floorId)?.buildingId ?? null) : null;
  }
  return null;
}

/**
 * C2 SceneViewport DOM layer: POI labels plus RoomMarker `label` buttons for the focused block only
 * (the overview stays clean). The adapter positions them and hides the ones that would overlap.
 */
export function SceneLabels(props: {
  host: SceneLabelHost;
  manifest: SceneManifest;
  states: RoomStateMap;
  options: Plan2DOptions;
  buildingId: string | null;
  floorId: string | null;
  onPickRoom: (roomId: string) => void;
  onSelectPoi: (poiId: string) => void;
}) {
  const { lang } = useI18n();
  const elements = useRef(new Map<string, { label: Omit<SceneLabel, 'element'>; element: HTMLElement }>());
  const { manifest, buildingId } = props;
  const rooms = buildingId ? roomsInOrder(manifest).filter((r) => floorById(manifest, r.floorId)?.buildingId === buildingId) : [];

  const register = (kind: SceneLabel['kind'], id: string, priority: number) => (element: HTMLElement | null) => {
    if (!element) return;
    elements.current.set(`${kind}:${id}`, { label: { kind, id, priority }, element });
    return () => void elements.current.delete(`${kind}:${id}`);
  };
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    // Controls and legend of this viewport: labels must not end up under them.
    const overlays = root.current?.closest('.r3d-scene')?.querySelectorAll('[data-scene-overlay] > *') ?? [];
    props.host.setLabels(
      [...elements.current.values()].map((e) => ({ ...e.label, element: e.element })),
      [...overlays],
    );
  });
  useLayoutEffect(() => () => props.host.setLabels([]), [props.host]);

  return (
    <div className="r3d-scene__labels" ref={root}>
      {manifest.pois.map((p) => (
        <button key={p.id} type="button" ref={register('poi', p.id, 1)} className="r3d-label r3d-label--poi" data-testid={`scene-poi-${p.id}`} onClick={() => props.onSelectPoi(p.id)}>
          <span>{poiLabel(manifest, p.id, lang)}</span>
        </button>
      ))}
      {rooms.map((room) => {
        const state = props.states[room.roomId] ?? 'available';
        const view = props.options.describeRoom(room, state);
        // Selected, then compared: their badges must not be the ones hidden by a collision (S3-QA-D03).
        const priority = state === 'selected' ? 5 : state === 'compared' ? 4 : (room.floorId === props.floorId ? 3 : 2) + (state === 'available' ? 0.5 : 0);
        return (
          <button
            key={room.roomId}
            type="button"
            ref={register('room', room.roomId, priority)}
            className="r3d-label"
            data-state={state}
            data-testid={`scene-room-${room.number}`}
            aria-label={accessibleName(view)}
            aria-pressed={state === 'selected' || undefined}
            onClick={() => props.onPickRoom(room.roomId)}
          >
            <span>
              {state === 'selected' ? <span aria-hidden="true">✓ </span> : null}
              {state === 'unavailable' ? <span aria-hidden="true">× </span> : null}
              {view.label}
              {view.detail ? ` · ${view.detail}` : ''}
              {/* Position 1–3, same cue as plan, legend and tray: never colour alone (WCAG 1.4.1). After the
                  price so the visible text keeps the order of the accessible name (WCAG 2.5.3). */}
              {state === 'compared' ? (
                <>
                  {' '}
                  <span className="r3d-label__badge">{view.glyph}</span>
                </>
              ) : null}
            </span>
          </button>
        );
      })}
    </div>
  );
}
