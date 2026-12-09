/**
 * C6 · Porta do motor 3D (`SceneController`) · v1.0.0 (congelado na F2)
 * Dono: Frontend. Consumidor: UI do hóspede/painel (via packages/scene).
 *
 * A UI só fala com a cena por esta interface (DIP): troca de motor (Three.js/R3F), testes sem WebGL
 * (NullSceneController) e a planta 2D (Plan2DSceneController) com a mesma API.
 *
 * Mudança incompatível exige 2.0.0; acréscimo compatível é MINOR.
 *
 * Changelog
 * - 1.0.0 · congelamento da F2, sem mudança de assinatura em relação à 0.2.0. Teste de contrato das três
 *   implementações em packages/scene/test/port-contract.test.ts.
 * - 0.1.0 · esqueleto de docs/prompts/06-contratos.md (load, setRoomStates, focus, onRoomPicked, setReducedMotion, dispose).
 * - 0.2.0 · pedido de mudança do Design (F1-DES, components.md SceneControls e LoadProgress), aceito pelo Frontend:
 *   + `load(…, { onProgress, signal })`: progresso real (bytes) e cancelamento ("Cancelar" do ViewModeSwitch).
 *   + `zoom('in' | 'out')` e `getZoomState()`: zoom só pelos botões/atalhos, limitado a `camera.limits` do C5
 *     (min/maxDistance); "+"/"−" ficam aria-disabled no limite. Sem zoom livre por roda/pinça.
 *   + `FocusTarget` virou união discriminada e ganhou `{ kind: 'floor' }` (planta troca de andar; no 3D foca o bloco).
 *   + `onError`: falhas depois do `load` (contexto WebGL perdido) para a UI voltar à planta.
 *   + `SceneLoadError` com `code` para a UI escolher o estado (cancelado ≠ erro).
 *   Compatível com 0.1.0 para quem só chama `focus({ kind, id })` com os quatro tipos originais (MINOR).
 *   `onError`, `SceneLoadError` e `FocusTarget.floor` foram além do pedido do Design; aceitos pelo Orquestrador
 *   como MINOR na v0.2.0 (parecer QA F1-FE, ciclo 1, 2026-12-08). Sem mudança de assinatura no ciclo 2.
 */
import type { SceneManifest } from '@resort3d/api-client';

export const SCENE_CONTROLLER_CONTRACT_VERSION = '1.0.0';

export type RoomId = string;
export type Unsubscribe = () => void;

/** Os cinco estados de quarto; mesmos nomes em `color.3d.*` (C1) e na planta 2D. */
export type RoomState = 'available' | 'dimmed' | 'selected' | 'compared' | 'unavailable';
export type SceneQuality = 'low' | 'medium' | 'high';

export type FocusTarget =
  | { kind: 'home' }
  | { kind: 'poi'; id: string }
  | { kind: 'room'; id: RoomId }
  | { kind: 'building'; id: string }
  | { kind: 'floor'; id: string };

export interface LoadProgress {
  readonly loadedBytes: number;
  /** Do `Content-Length` ou de `assets.model.bytes` (C5); null = progresso indeterminado. */
  readonly totalBytes: number | null;
  /** 0..1 quando `totalBytes` é conhecido; null caso contrário. */
  readonly fraction: number | null;
}

export interface LoadOptions {
  readonly quality: SceneQuality;
  readonly onProgress?: (progress: LoadProgress) => void;
  /** Abortar rejeita `load` com `SceneLoadError('aborted')` e libera tudo o que já foi criado. */
  readonly signal?: AbortSignal;
}

export interface ZoomState {
  readonly canZoomIn: boolean;
  readonly canZoomOut: boolean;
}

export type SceneErrorCode = 'aborted' | 'network' | 'invalid-model' | 'webgl-unavailable' | 'context-lost';

export class SceneLoadError extends Error {
  readonly code: SceneErrorCode;
  constructor(code: SceneErrorCode, message?: string, options?: { cause?: unknown }) {
    super(message ?? code, options);
    this.name = 'SceneLoadError';
    this.code = code;
  }
}

export interface SceneController {
  /** Resolve depois do primeiro quadro desenhado com a câmera em `camera.home` e o pick ativo. */
  load(manifest: SceneManifest, opts: LoadOptions): Promise<void>;
  /** Mapa completo `roomId → estado` (calculado uma vez em packages/domain e aplicado às três visões). */
  setRoomStates(states: Readonly<Record<RoomId, RoomState>>): void;
  /** Navegação guiada; câmera sempre dentro de `camera.limits`. `animate: false` (ou reduced motion) salta. */
  focus(target: FocusTarget, opts?: { animate: boolean }): Promise<void>;
  /** Um passo de zoom dentro de `camera.limits.minDistance..maxDistance`. Devolve o estado após o passo. */
  zoom(direction: 'in' | 'out', opts?: { animate: boolean }): Promise<ZoomState>;
  getZoomState(): ZoomState;
  onRoomPicked(handler: (roomId: RoomId) => void): Unsubscribe;
  onError(handler: (error: SceneLoadError) => void): Unsubscribe;
  setReducedMotion(enabled: boolean): void;
  /** Libera GPU, listeners e DOM. Idempotente. */
  dispose(): void;
}
