import type { SceneManifest } from '@resort3d/api-client';
import {
  AmbientLight,
  Box3,
  Color,
  DirectionalLight,
  PerspectiveCamera,
  Raycaster,
  Scene,
  TOUCH,
  Vector2,
  Vector3,
  WebGLRenderer,
  type Material,
  type Mesh,
  type MeshStandardMaterial,
  type Object3D,
  type Texture,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { resolveAssetUrl } from '../asset-url';
import { Listeners } from '../emitter';
import { avoidObstacles, declutter, type LabelRect, type SceneLabel, type SceneLabelHost } from '../labels';
import {
  SceneLoadError,
  type FocusTarget,
  type LoadOptions,
  type RoomId,
  type RoomState,
  type SceneController,
  type SceneQuality,
  type Unsubscribe,
  type ZoomState,
} from '../port';
import type { ThreeSceneControllerOptions } from './types';

const PIXEL_RATIO: Record<SceneQuality, number> = { low: 1, medium: 1.5, high: 2 };
const ZOOM_FACTOR = 0.8;
const ROOM_VIEW_DISTANCE = 30;
const BUILDING_VIEW_DISTANCE = 90;
const EPS = 1e-3;

/** motion.camera easing cubic-bezier(0.4, 0, 0.2, 1), solved numerically. */
function cameraEase(t: number): number {
  const bez = (a: number, b: number, s: number) => 3 * a * s * (1 - s) ** 2 + 3 * b * s * s * (1 - s) + s ** 3;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 20; i++) {
    const mid = (lo + hi) / 2;
    if (bez(0.4, 0.2, mid) < t) lo = mid;
    else hi = mid;
  }
  return bez(0, 1, (lo + hi) / 2);
}

/**
 * ThreeSceneController (spike F1): WebGL adapter of the C6 port.
 * Loads the manifest model with real byte progress and cancellation, colours ROOM_* nodes by state,
 * guided camera inside camera.limits (no pan, no wheel/pinch zoom; zoom only through zoom()),
 * raycast picking, reduced motion and full GPU disposal.
 */
export class ThreeSceneController implements SceneController, SceneLabelHost {
  private renderer: WebGLRenderer | null = null;
  private scene: Scene | null = null;
  private camera: PerspectiveCamera | null = null;
  private controls: OrbitControls | null = null;
  private manifest: SceneManifest | null = null;
  private readonly roomMeshes = new Map<RoomId, Mesh>();
  private readonly meshToRoom = new Map<Object3D, RoomId>();
  private states: Readonly<Record<RoomId, RoomState>> = {};
  private reducedMotion = false;
  private animation: { from: [Vector3, Vector3]; to: [Vector3, Vector3]; start: number; duration: number; done: () => void } | null = null;
  private readonly picked = new Listeners<RoomId>();
  private readonly errors = new Listeners<SceneLoadError>();
  private readonly cleanups: Array<() => void> = [];
  private disposed = false;
  private labels: Array<SceneLabel & { anchor: Vector3; width: number; height: number }> = [];
  private labelPose = '';
  private obstacles: readonly Element[] = [];

  constructor(private readonly container: HTMLElement, private readonly options: ThreeSceneControllerOptions) {}

  async load(manifest: SceneManifest, opts: LoadOptions): Promise<void> {
    this.manifest = manifest;
    const { signal } = opts;
    try {
      const url = this.pickModelUrl(manifest, opts.quality);
      const buffer = await this.download(url, manifest.assets.model.bytes ?? null, opts);
      const loader = new GLTFLoader();
      if (manifest.assets.model.compression?.includes('meshopt')) {
        const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js');
        loader.setMeshoptDecoder(MeshoptDecoder);
      }
      const gltf = await loader.parseAsync(buffer, url.slice(0, url.lastIndexOf('/') + 1)).catch((cause: unknown) => {
        throw new SceneLoadError('invalid-model', 'Modelo glTF inválido', { cause });
      });
      if (signal?.aborted) throw new SceneLoadError('aborted');
      this.setup(opts.quality);
      this.scene!.add(gltf.scene);
      this.indexRooms(gltf.scene, manifest);
      this.applyStates();
      this.jumpTo(manifest.camera.home.position, manifest.camera.home.target);
      this.renderer!.render(this.scene!, this.camera!);
      this.renderer!.setAnimationLoop((t) => this.frame(t));
    } catch (error) {
      this.teardown();
      if (error instanceof SceneLoadError) throw error;
      if (signal?.aborted) throw new SceneLoadError('aborted', undefined, { cause: error });
      throw new SceneLoadError('network', 'Falha ao baixar o modelo 3D', { cause: error });
    }
  }

  setRoomStates(states: Readonly<Record<RoomId, RoomState>>): void {
    this.states = states;
    this.applyStates();
  }

  focus(target: FocusTarget, opts: { animate: boolean } = { animate: true }): Promise<void> {
    const view = this.viewFor(target);
    if (!view) return Promise.resolve();
    return this.moveTo(view[0], view[1], opts.animate);
  }

  async zoom(direction: 'in' | 'out', opts: { animate: boolean } = { animate: true }): Promise<ZoomState> {
    const cam = this.camera;
    const controls = this.controls;
    const limits = this.manifest?.camera.limits;
    if (!cam || !controls || !limits) return this.getZoomState();
    // Quick taps add up: step from where the camera is heading, not from the middle of the animation.
    const [position, target] = this.animation?.to ?? [cam.position, controls.target];
    const offset = position.clone().sub(target);
    const distance = Math.min(limits.maxDistance, Math.max(limits.minDistance, offset.length() * (direction === 'in' ? ZOOM_FACTOR : 1 / ZOOM_FACTOR)));
    await this.moveTo(target.clone().add(offset.setLength(distance)).toArray(), target.toArray(), opts.animate);
    return this.getZoomState();
  }

  getZoomState(): ZoomState {
    const limits = this.manifest?.camera.limits;
    if (!this.camera || !this.controls || !limits) return { canZoomIn: false, canZoomOut: false };
    const [position, target] = this.animation?.to ?? [this.camera.position, this.controls.target];
    const d = position.distanceTo(target);
    return { canZoomIn: d > limits.minDistance + EPS, canZoomOut: d < limits.maxDistance - EPS };
  }

  setLabels(labels: readonly SceneLabel[], obstacles: readonly Element[] = []): void {
    this.labels = [];
    this.obstacles = obstacles;
    for (const label of labels) {
      const anchor = this.anchorOf(label);
      if (anchor) this.labels.push({ ...label, anchor, width: 0, height: 0 });
      else label.element.style.visibility = 'hidden';
    }
    this.labelPose = '';
    this.placeLabels();
  }

  onRoomPicked(handler: (roomId: RoomId) => void): Unsubscribe {
    return this.picked.add(handler);
  }

  onError(handler: (error: SceneLoadError) => void): Unsubscribe {
    return this.errors.add(handler);
  }

  setReducedMotion(enabled: boolean): void {
    this.reducedMotion = enabled;
    if (this.controls) this.controls.enableDamping = !enabled;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.teardown();
    this.picked.clear();
    this.errors.clear();
  }

  // ---------- loading ----------

  private pickModelUrl(manifest: SceneManifest, quality: SceneQuality): string {
    const lods = [...(manifest.assets.lods ?? [])].sort((a, b) => a.level - b.level);
    // low → lightest LOD (highest level); medium/high → main model (LOD 0 when listed).
    const chosen = quality === 'low' && lods.length > 0 ? lods[lods.length - 1]!.url : manifest.assets.model.url;
    return resolveAssetUrl(chosen, this.options.assetBaseUrl);
  }

  private async download(url: string, declaredBytes: number | null, opts: LoadOptions): Promise<ArrayBuffer> {
    const res = await (this.options.fetch ?? fetch)(url, { signal: opts.signal });
    if (!res.ok) throw new SceneLoadError('network', `HTTP ${res.status} ao baixar ${url}`);
    const header = Number(res.headers.get('Content-Length'));
    const total = Number.isFinite(header) && header > 0 && !res.headers.get('Content-Encoding') ? header : declaredBytes;
    const report = (loaded: number) =>
      opts.onProgress?.({ loadedBytes: loaded, totalBytes: total, fraction: total ? Math.min(1, loaded / total) : null });
    if (!res.body) {
      const buf = await res.arrayBuffer();
      report(buf.byteLength);
      return buf;
    }
    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let loaded = 0;
    report(0);
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      loaded += value.byteLength;
      report(loaded);
    }
    const out = new Uint8Array(loaded);
    let offset = 0;
    for (const c of chunks) {
      out.set(c, offset);
      offset += c.byteLength;
    }
    return out.buffer;
  }

  private setup(quality: SceneQuality): void {
    let renderer: WebGLRenderer;
    try {
      renderer = new WebGLRenderer({ antialias: quality !== 'low', powerPreference: quality === 'high' ? 'high-performance' : 'default' });
    } catch (cause) {
      throw new SceneLoadError('webgl-unavailable', 'WebGL indisponível', { cause });
    }
    renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio ?? 1, PIXEL_RATIO[quality]));
    const canvas = renderer.domElement;
    canvas.setAttribute('aria-hidden', 'true');
    canvas.dataset.testid = 'scene-canvas';
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.touchAction = 'pan-y';
    this.container.append(canvas);

    const scene = new Scene();
    scene.background = new Color(this.options.background);
    scene.add(new AmbientLight(0xffffff, 1.2));
    const sun = new DirectionalLight(0xffffff, 2);
    sun.position.set(80, 160, 120);
    scene.add(sun);

    const camera = new PerspectiveCamera(45, 1, 0.5, 2000);
    const controls = new OrbitControls(camera, canvas);
    const limits = this.manifest!.camera.limits;
    Object.assign(controls, {
      enablePan: false,
      enableZoom: false, // zoom only through zoom() (C6 0.2.0); the wheel keeps scrolling the page
      enableDamping: !this.reducedMotion,
      minDistance: limits.minDistance,
      maxDistance: limits.maxDistance,
      minPolarAngle: limits.minPolar,
      maxPolarAngle: limits.maxPolar,
    });
    // One finger scrolls the page (touch-action: pan-y); two fingers orbit.
    controls.touches = { ONE: null as unknown as TOUCH, TWO: TOUCH.ROTATE };

    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.controls = controls;

    const resize = () => {
      const w = this.container.clientWidth || 1;
      const h = this.container.clientHeight || 1;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(resize);
      ro.observe(this.container);
      this.cleanups.push(() => ro.disconnect());
    }
    this.listenPicking(canvas);
    const onLost = (e: Event) => {
      e.preventDefault();
      this.errors.emit(new SceneLoadError('context-lost', 'Contexto WebGL perdido'));
    };
    canvas.addEventListener('webglcontextlost', onLost);
    this.cleanups.push(() => canvas.removeEventListener('webglcontextlost', onLost));
  }

  private indexRooms(root: Object3D, manifest: SceneManifest): void {
    const byNode = new Map(manifest.rooms.map((r) => [r.nodeName, r.roomId]));
    root.traverse((obj) => {
      const roomId = byNode.get(obj.name);
      if (!roomId) return;
      const mesh = (obj as Mesh).isMesh ? (obj as Mesh) : (obj.children.find((c) => (c as Mesh).isMesh) as Mesh | undefined);
      if (!mesh) return;
      // Own material per room so each one can show its state.
      mesh.material = (Array.isArray(mesh.material) ? mesh.material[0]! : mesh.material).clone();
      this.roomMeshes.set(roomId, mesh);
      this.meshToRoom.set(mesh, roomId);
    });
  }

  private applyStates(): void {
    const colors = this.options.stateColors;
    for (const [roomId, mesh] of this.roomMeshes) {
      const state = this.states[roomId] ?? 'available';
      const mat = mesh.material as MeshStandardMaterial;
      const fill = state === 'available' ? colors.available.ring : colors[state].fill;
      mat.color.set(fill);
      mat.emissive?.set(state === 'selected' ? colors.selected.fill : '#000000');
      mat.emissiveIntensity = state === 'selected' ? 0.35 : 0;
      mat.transparent = state === 'dimmed';
      mat.opacity = state === 'dimmed' ? 0.45 : 1;
      // Non-chromatic cue in 3D: unavailable rooms sink, selected rise (DOM labels carry the text cue, S1).
      mesh.scale.y = state === 'unavailable' ? 0.55 : state === 'selected' ? 1.15 : 1;
    }
  }

  // ---------- camera ----------

  private viewFor(target: FocusTarget): [number[], number[]] | null {
    const m = this.manifest;
    if (!m || !this.scene) return null;
    if (target.kind === 'home') return [m.camera.home.position, m.camera.home.target];
    if (target.kind === 'poi') {
      const poi = m.pois.find((p) => p.id === target.id);
      return poi ? [poi.viewpoint.position, poi.viewpoint.target] : null;
    }
    const centreOf = (objects: Object3D[]): Vector3 | null => {
      if (!objects.length) return null;
      const box = new Box3();
      for (const o of objects) box.expandByObject(o);
      return box.getCenter(new Vector3());
    };
    let centre: Vector3 | null;
    let distance = BUILDING_VIEW_DISTANCE;
    if (target.kind === 'room') {
      const mesh = this.roomMeshes.get(target.id);
      centre = mesh ? centreOf([mesh]) : null;
      distance = ROOM_VIEW_DISTANCE;
    } else {
      const buildingId = target.kind === 'building' ? target.id : m.buildings.find((b) => b.floors.some((f) => f.id === target.id))?.id;
      const building = m.buildings.find((b) => b.id === buildingId);
      const node = building?.nodeName ? this.scene.getObjectByName(building.nodeName) : undefined;
      const floorIds = new Set(building?.floors.map((f) => f.id));
      const rooms = m.rooms.filter((r) => floorIds.has(r.floorId)).map((r) => this.roomMeshes.get(r.roomId)).filter((x): x is Mesh => !!x);
      centre = centreOf(rooms.length ? rooms : node ? [node] : []);
    }
    if (!centre) return null;
    // Keep the home viewing direction so moves feel guided, not free flight.
    const home = new Vector3(...(m.camera.home.position as [number, number, number])).sub(new Vector3(...(m.camera.home.target as [number, number, number])));
    const position = centre.clone().add(home.setLength(distance));
    return [position.toArray(), centre.toArray()];
  }

  private jumpTo(position: number[], target: number[]): void {
    this.camera!.position.set(position[0]!, position[1]!, position[2]!);
    this.controls!.target.set(target[0]!, target[1]!, target[2]!);
    this.controls!.update();
  }

  private moveTo(position: number[], target: number[], animate: boolean): Promise<void> {
    const cam = this.camera;
    const controls = this.controls;
    if (!cam || !controls) return Promise.resolve();
    this.animation?.done();
    if (!animate || this.reducedMotion) {
      this.jumpTo(position, target);
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      this.animation = {
        from: [cam.position.clone(), controls.target.clone()],
        to: [new Vector3(...(position as [number, number, number])), new Vector3(...(target as [number, number, number]))],
        start: performance.now(),
        duration: this.options.cameraDurationMs ?? 900,
        done: () => {
          this.animation = null;
          resolve();
        },
      };
    });
  }

  private frame(time: number): void {
    const { renderer, scene, camera, controls } = this;
    if (!renderer || !scene || !camera || !controls) return;
    const a = this.animation;
    if (a) {
      const t = Math.min(1, (performance.now() - a.start) / a.duration);
      const k = cameraEase(t);
      camera.position.lerpVectors(a.from[0], a.to[0], k);
      controls.target.lerpVectors(a.from[1], a.to[1], k);
      if (t >= 1) a.done();
    }
    controls.update();
    renderer.render(scene, camera);
    this.placeLabels();
    this.options.frameSampler?.tick(time);
  }

  // ---------- DOM labels ----------

  /** Top centre of the room box or POI node, in world coordinates. */
  private anchorOf(label: SceneLabel): Vector3 | null {
    const poi = label.kind === 'poi' ? this.manifest?.pois.find((p) => p.id === label.id) : undefined;
    const object = label.kind === 'room' ? this.roomMeshes.get(label.id) : poi && this.scene?.getObjectByName(poi.nodeName);
    if (!object) return poi ? new Vector3(...(poi.viewpoint.target as [number, number, number])) : null;
    const box = new Box3().setFromObject(object);
    const centre = box.getCenter(new Vector3());
    return centre.setY(box.max.y);
  }

  /** Runs after each frame but only touches the DOM when the camera, the size or the label set changed. */
  private placeLabels(): void {
    const { camera } = this;
    if (!camera || !this.labels.length) return;
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    camera.updateMatrixWorld();
    // The projection is part of the pose: the resize observer updates the aspect one frame after the size changes.
    const pose = `${w}x${h}|${[...camera.matrixWorld.elements, ...camera.projectionMatrix.elements].map((n) => n.toFixed(3)).join()}`;
    if (pose === this.labelPose) return;
    this.labelPose = pose;
    const point = new Vector3();
    const origin = this.container.getBoundingClientRect();
    const boxes = this.obstacles.map((o) => {
      const r = o.getBoundingClientRect();
      return { left: r.left - origin.left, top: r.top - origin.top, right: r.right - origin.left, bottom: r.bottom - origin.top };
    });
    const onScreen = this.labels.map((l) => {
      point.copy(l.anchor).project(camera);
      const x = ((point.x + 1) / 2) * w;
      const y = ((1 - point.y) / 2) * h;
      // offsetWidth forces layout: read once per label.
      l.width ||= l.element.offsetWidth;
      l.height ||= l.element.offsetHeight;
      const width = l.width || 96;
      const height = l.height || 44;
      // A label that is partly on screen is pinned inside the side edge, so places near it stay reachable.
      const inside = point.z > -1 && point.z < 1 && x + width / 2 > 0 && x - width / 2 < w && y - height >= 0 && y <= h;
      const anchored: LabelRect = { x: Math.min(w - width / 2, Math.max(width / 2, x)), y, width, height, priority: l.element === document.activeElement ? Infinity : l.priority };
      const free = inside ? avoidObstacles(anchored, boxes, w) : null;
      return { l, visible: !!free, rect: free ?? anchored };
    });
    const candidates = onScreen.filter((c) => c.visible);
    const shown = new Set(declutter(candidates.map((c) => c.rect)).flatMap((ok, i) => (ok ? [candidates[i]!.l] : [])));
    for (const { l, rect } of onScreen) {
      l.element.style.visibility = shown.has(l) ? 'visible' : 'hidden';
      l.element.style.transform = `translate(${Math.round(rect.x - rect.width / 2)}px, ${Math.round(rect.y - rect.height)}px)`;
    }
  }

  // ---------- picking ----------

  private listenPicking(canvas: HTMLCanvasElement): void {
    const raycaster = new Raycaster();
    const pointer = new Vector2();
    let down: { x: number; y: number } | null = null;
    const onDown = (e: PointerEvent) => {
      down = { x: e.clientX, y: e.clientY };
    };
    const onUp = (e: PointerEvent) => {
      if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6 || !this.camera) return;
      down = null;
      const rect = canvas.getBoundingClientRect();
      pointer.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
      raycaster.setFromCamera(pointer, this.camera);
      const hit = raycaster.intersectObjects([...this.roomMeshes.values()], false)[0];
      const roomId = hit ? this.meshToRoom.get(hit.object) : undefined;
      if (roomId) this.picked.emit(roomId);
    };
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointerup', onUp);
    this.cleanups.push(() => {
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointerup', onUp);
    });
  }

  // ---------- disposal ----------

  private teardown(): void {
    this.animation?.done();
    for (const c of this.cleanups.splice(0)) c();
    this.renderer?.setAnimationLoop(null);
    this.controls?.dispose();
    this.scene?.traverse((obj) => {
      const mesh = obj as Mesh;
      if (!mesh.isMesh) return;
      mesh.geometry?.dispose();
      for (const mat of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) disposeMaterial(mat);
    });
    this.scene?.clear();
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer.forceContextLoss();
      this.renderer.domElement.remove();
    }
    this.labels = [];
    this.obstacles = [];
    this.roomMeshes.clear();
    this.meshToRoom.clear();
    this.renderer = null;
    this.scene = null;
    this.camera = null;
    this.controls = null;
  }
}

function disposeMaterial(mat: Material | undefined): void {
  if (!mat) return;
  for (const value of Object.values(mat)) if ((value as Texture | null)?.isTexture) (value as Texture).dispose();
  mat.dispose();
}
