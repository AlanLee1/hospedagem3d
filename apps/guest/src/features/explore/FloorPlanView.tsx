import { useEffect, useRef, useState } from 'react';
import type { SceneManifest } from '@resort3d/api-client';
import { roomsOnFloor, type RoomStateMap } from '@resort3d/domain';
import { accessibleName, Plan2DSceneController, type Plan2DOptions } from '@resort3d/scene';
import { useI18n } from '../../app/i18n';

/** Hosts the Plan2DSceneController (the 2D implementation of the C6 port). URL drives the floor. */
export function FloorPlanView(props: {
  manifest: SceneManifest;
  states: RoomStateMap;
  floorId: string | null;
  selectedRoomId: string | null;
  options: Plan2DOptions;
  onPick: (roomId: string) => void;
  label: string;
}) {
  const { t } = useI18n();
  const host = useRef<HTMLDivElement>(null);
  const [controller, setController] = useState<Plan2DSceneController | null>(null);
  const [failed, setFailed] = useState(false);
  const latest = useRef(props);
  latest.current = props;

  /** A drawing failure never leaves an empty card: the floor becomes a short list (C2 `state.planError`). */
  const guard = async (work: () => unknown) => {
    try {
      await work();
    } catch (error) {
      console.error('[resort3d] floor plan failed', error);
      setFailed(true);
    }
  };

  useEffect(() => {
    let alive = true;
    let c: Plan2DSceneController | null = null;
    setFailed(false);
    void guard(async () => {
      c = new Plan2DSceneController(host.current!, latest.current.options);
      c.onRoomPicked((id) => latest.current.onPick(id));
      await c.load(props.manifest, { quality: 'low' });
      if (!alive) return;
      if (latest.current.floorId) await c.focus({ kind: 'floor', id: latest.current.floorId });
      c.setRoomStates(latest.current.states);
      setController(c);
    });
    return () => {
      alive = false;
      c?.dispose();
      setController(null);
    };
  }, [props.manifest]);

  useEffect(() => {
    if (controller) void guard(() => controller.setOptions(props.options));
  }, [controller, props.options]);
  useEffect(() => {
    if (controller) void guard(() => controller.setRoomStates(props.states));
  }, [controller, props.states]);
  useEffect(() => {
    if (controller && props.floorId) void guard(() => controller.focus({ kind: 'floor', id: props.floorId! }));
  }, [controller, props.floorId]);
  useEffect(() => {
    if (controller && props.selectedRoomId) void guard(() => controller.focus({ kind: 'room', id: props.selectedRoomId! }));
  }, [controller, props.selectedRoomId]);

  return (
    <>
      <div ref={host} className="r3d-plan" aria-label={props.label} role="region" hidden={failed} />
      {failed ? (
        <div className="r3d-plan-error" data-testid="plan-error">
          <p role="status">{t('state.planError')}</p>
          <ul aria-label={props.label}>
            {roomsOnFloor(props.manifest, props.floorId ?? '').map((room) => {
              const state = props.states[room.roomId] ?? 'available';
              const view = props.options.describeRoom(room, state);
              return (
                <li key={room.roomId}>
                  <button type="button" className="r3d-btn r3d-btn--secondary r3d-btn--sm" aria-label={accessibleName(view)} aria-pressed={state === 'selected' || undefined} onClick={() => props.onPick(room.roomId)}>
                    {view.label}
                    {view.detail ? ` · ${view.detail}` : ''}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
    </>
  );
}
