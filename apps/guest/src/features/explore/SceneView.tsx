import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import type { SceneManifest } from '@resort3d/api-client';
import type { RoomStateMap, SceneQuality } from '@resort3d/domain';
import { markOnce, PERF_MARKS, perfSamplerFromUrl, SceneLoadError, supportsLabels, type FocusTarget, type SceneController, type SceneLabelHost, type ZoomState } from '@resort3d/scene';
import { tokenValue } from '@resort3d/ui';
import { config } from '../../config';
import { track } from '../../app/analytics';
import { useI18n } from '../../app/i18n';
import type { ThreeStatus } from './ViewModeSwitch';

export interface FocusRequest {
  target: FocusTarget;
  seq: number;
}

/** Factory seam: tests inject a NullSceneController; the app loads the WebGL adapter lazily. */
export type SceneFactory = (host: HTMLElement) => Promise<SceneController>;

export const createThreeScene: SceneFactory = async (host) => {
  const { ThreeSceneController } = await import('@resort3d/scene/three');
  const c = (state: string) => ({ fill: String(tokenValue(`color.3d.${state}.fill`)), ring: String(tokenValue(`color.3d.${state}.ring`)) });
  return new ThreeSceneController(host, {
    assetBaseUrl: config.assetBaseUrl,
    background: String(tokenValue('color.surface.scene')),
    stateColors: { available: c('available'), dimmed: c('dimmed'), selected: c('selected'), compared: c('compared'), unavailable: c('unavailable') },
    frameSampler: perfSamplerFromUrl(),
    cameraDurationMs: parseInt(String((tokenValue('motion.camera') as { duration: string }).duration), 10),
  });
};

/** C2 SceneViewport: owns the 3D controller lifecycle; the canvas is aria-hidden (list and plan carry the content). */
export function SceneView(props: {
  manifest: SceneManifest;
  states: RoomStateMap;
  quality: SceneQuality;
  visible: boolean;
  reducedMotion: boolean;
  focusRequest: FocusRequest | null;
  factory: SceneFactory;
  attempt: number;
  onPick: (roomId: string) => void;
  onStatus: (s: ThreeStatus, error?: SceneLoadError) => void;
  onHome: () => void;
  onNext: () => void;
  hasAvailable: boolean;
  /** Panel drawn over the scene (legend on lg+). */
  overlay?: ReactNode;
  /** DOM label layer, rendered when the adapter can place labels. */
  labels?: (host: SceneLabelHost) => ReactNode;
}) {
  const { t, lang } = useI18n();
  const host = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const [controller, setController] = useState<SceneController | null>(null);
  const [zoom, setZoom] = useState<ZoomState>({ canZoomIn: true, canZoomOut: true });
  const latest = useRef({ ...props, lang });
  latest.current = { ...props, lang };

  useEffect(() => {
    const abort = new AbortController();
    let c: SceneController | null = null;
    let disposed = false;
    const started = performance.now();
    markOnce(PERF_MARKS.sceneRequested, true);
    latest.current.onStatus({ phase: 'loading', percent: null });
    void (async () => {
      try {
        c = await latest.current.factory(host.current!);
        if (disposed) return c.dispose();
        c.onRoomPicked((id) => latest.current.onPick(id));
        c.onError((e) => latest.current.onStatus({ phase: 'error' }, e));
        c.setReducedMotion(latest.current.reducedMotion);
        await c.load(latest.current.manifest, {
          quality: latest.current.quality,
          signal: abort.signal,
          onProgress: (p) => latest.current.onStatus({ phase: 'loading', percent: p.fraction === null ? null : Math.round(p.fraction * 100) }),
        });
        if (disposed) return;
        c.setRoomStates(latest.current.states);
        markOnce(PERF_MARKS.sceneReady, true);
        setController(c);
        setZoom(c.getZoomState());
        latest.current.onStatus({ phase: 'ready' }, undefined);
        track('scene_loaded', latest.current.lang, { durationMs: Math.round(performance.now() - started), quality: latest.current.quality, mode: '3d' }, true);
      } catch (e) {
        if (disposed) return;
        const err = e instanceof SceneLoadError ? e : new SceneLoadError('network', String(e), { cause: e });
        latest.current.onStatus(err.code === 'aborted' ? { phase: 'idle' } : { phase: 'error' }, err);
      }
    })();
    return () => {
      disposed = true;
      abort.abort();
      c?.dispose();
      setController(null);
    };
  }, [props.manifest, props.attempt]);

  useEffect(() => {
    controller?.setRoomStates(props.states);
  }, [controller, props.states]);
  useEffect(() => {
    controller?.setReducedMotion(props.reducedMotion);
  }, [controller, props.reducedMotion]);
  useEffect(() => {
    if (controller && props.focusRequest) {
      void controller.focus(props.focusRequest.target, { animate: !props.reducedMotion }).then(() => setZoom(controller.getZoomState()));
    }
    // reducedMotion is read at request time on purpose: changing it must not replay the last move.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [controller, props.focusRequest]);

  // lg+: the scene ends inside the first screen, whatever is above it (chips, banners), S2-QA-D03.
  useLayoutEffect(() => {
    const fit = () => {
      const el = root.current;
      if (!el) return;
      el.style.height = '';
      if (!props.visible || !window.matchMedia?.('(min-width: 1024px)').matches) return;
      const tray = document.querySelector<HTMLElement>('[data-testid="compare-tray"]')?.offsetHeight ?? 0;
      const room = window.innerHeight - (el.getBoundingClientRect().top + window.scrollY) - tray - 16;
      el.style.height = `${Math.round(Math.max(360, Math.min(640, room)))}px`;
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  });

  const doZoom = async (direction: 'in' | 'out') => {
    if (!controller) return;
    const s = controller.getZoomState();
    if ((direction === 'in' && !s.canZoomIn) || (direction === 'out' && !s.canZoomOut)) return;
    setZoom(await controller.zoom(direction, { animate: !props.reducedMotion }));
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === '+' || e.key === '=') void doZoom('in');
    else if (e.key === '-' || e.key === '−') void doZoom('out');
    else if (e.key === 'h' || e.key === 'H') props.onHome();
    else if (e.key === 'n' || e.key === 'N') props.onNext();
    else return;
    e.preventDefault();
  };

  return (
    <div ref={root} className="r3d-scene" hidden={!props.visible} data-testid="scene-viewport" onKeyDown={onKey}>
      <div
        ref={host}
        className="r3d-scene__canvas"
        tabIndex={props.visible ? 0 : -1}
        role="group"
        aria-label={t('view.3d')}
        aria-describedby="r3d-scene-shortcuts"
      />
      <p id="r3d-scene-shortcuts" className="r3d-sr-only">{t('scene.shortcuts')}</p>
      {props.visible && controller && supportsLabels(controller) ? props.labels?.(controller) : null}
      <div className="r3d-scene__controls" data-scene-overlay>
        <button type="button" className="r3d-btn r3d-btn--icon" aria-label={t('scene.zoomIn')} aria-disabled={!zoom.canZoomIn || undefined} onClick={() => void doZoom('in')}>+</button>
        <button type="button" className="r3d-btn r3d-btn--icon" aria-label={t('scene.zoomOut')} aria-disabled={!zoom.canZoomOut || undefined} onClick={() => void doZoom('out')}>−</button>
        <button type="button" className="r3d-btn r3d-btn--icon" aria-label={t('place.homeA11y')} onClick={props.onHome}>⌂</button>
        {props.hasAvailable ? (
          <button type="button" className="r3d-btn r3d-btn--secondary r3d-btn--sm" onClick={props.onNext}>
            <span className="r3d-only-md-up">{t('scene.next')}</span>
            <span className="r3d-only-sm">{t('scene.nextShort')}</span> →
          </button>
        ) : (
          <span className="r3d-scene__none">{t('state.noneAvailableShort')}</span>
        )}
      </div>
      {props.overlay ? <div className="r3d-scene__overlay" data-scene-overlay>{props.overlay}</div> : null}
    </div>
  );
}
