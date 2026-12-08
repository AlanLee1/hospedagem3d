export type SceneQuality = 'low' | 'medium' | 'high';

export interface DeviceProfile {
  readonly viewportWidth: number;
  /** navigator.connection.effectiveType 2g/3g, or > 3 s without response. */
  readonly slowNetwork: boolean;
  /** navigator.deviceMemory (GB), when the browser exposes it. */
  readonly deviceMemoryGb?: number;
}

/** C2 ViewModeSwitch: low on sm, medium on md, high on lg+; low on slow network or ≤ 2 GB. */
export function chooseQuality(p: DeviceProfile): SceneQuality {
  if (p.slowNetwork || (p.deviceMemoryGb !== undefined && p.deviceMemoryGb <= 2)) return 'low';
  if (p.viewportWidth < 768) return 'low';
  if (p.viewportWidth < 1024) return 'medium';
  return 'high';
}

export interface Capabilities {
  readonly webgl2: boolean;
  readonly deviceMemoryGb?: number;
  readonly saveData: boolean;
}

/** Prompt 03 §2: no WebGL2, little memory or saveData → 2D + list only. */
export function canUse3d(c: Capabilities): boolean {
  if (!c.webgl2 || c.saveData) return false;
  return c.deviceMemoryGb === undefined || c.deviceMemoryGb >= 2;
}

/** Initial view when the URL has none: plan on phone/tablet; 3D on desktop when possible. */
export function defaultViewMode(viewportWidth: number, threeDPossible: boolean, slowNetwork: boolean): 'plan' | '3d' {
  return viewportWidth >= 1024 && threeDPossible && !slowNetwork ? '3d' : 'plan';
}
