import type { BoardType } from '@resort3d/api-client';

/**
 * "A handoff happened in this session" mark (C2 ReturnBanner). sessionStorage, no personal data:
 * only the resort, the link expiry and the meal plan the guest had chosen (the room is in the URL).
 */
const KEY = 'r3d:handoff';

export interface HandoffMarker {
  readonly slug: string;
  readonly expiresAt: string;
  readonly board: BoardType | null;
}

export function writeMarker(marker: HandoffMarker): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(marker));
  } catch {
    // storage blocked: the return still restores the state from the URL, only the banner is lost
  }
}

export function readMarker(slug: string): HandoffMarker | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as Partial<HandoffMarker>;
    return value.slug === slug && typeof value.expiresAt === 'string' ? { slug, expiresAt: value.expiresAt, board: value.board ?? null } : null;
  } catch {
    return null;
  }
}

export function clearMarker(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // nothing to clear
  }
}

export const isExpired = (expiresAt: string, now = Date.now()): boolean => !(new Date(expiresAt).getTime() > now);

/** Only web links leave the app (the link comes from the booking engine through our API). */
export function isWebUrl(value: string): boolean {
  try {
    const { protocol } = new URL(value);
    return protocol === 'https:' || protocol === 'http:';
  } catch {
    return false;
  }
}
