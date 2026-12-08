import { useEffect, useRef, useState } from 'react';
import type { SceneManifest } from '@resort3d/api-client';
import type { RoomStateMap } from '@resort3d/domain';
import { Plan2DSceneController, type Plan2DOptions } from '@resort3d/scene';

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
  const host = useRef<HTMLDivElement>(null);
  const [controller, setController] = useState<Plan2DSceneController | null>(null);
  const latest = useRef(props);
  latest.current = props;

  useEffect(() => {
    const c = new Plan2DSceneController(host.current!, latest.current.options);
    const off = c.onRoomPicked((id) => latest.current.onPick(id));
    let alive = true;
    void c.load(props.manifest, { quality: 'low' }).then(() => {
      if (!alive) return;
      if (latest.current.floorId) void c.focus({ kind: 'floor', id: latest.current.floorId });
      c.setRoomStates(latest.current.states);
      setController(c);
    });
    return () => {
      alive = false;
      off();
      c.dispose();
      setController(null);
    };
  }, [props.manifest]);

  useEffect(() => {
    controller?.setOptions(props.options);
  }, [controller, props.options]);
  useEffect(() => {
    controller?.setRoomStates(props.states);
  }, [controller, props.states]);
  useEffect(() => {
    if (controller && props.floorId) void controller.focus({ kind: 'floor', id: props.floorId });
  }, [controller, props.floorId]);
  useEffect(() => {
    if (controller && props.selectedRoomId) void controller.focus({ kind: 'room', id: props.selectedRoomId });
  }, [controller, props.selectedRoomId]);

  return <div ref={host} className="r3d-plan" aria-label={props.label} role="region" />;
}
