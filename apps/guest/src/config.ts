/** Runtime configuration from build-time env (Vite). See apps/guest/README.md. */
const apiBaseUrl: string = import.meta.env.VITE_API_BASE_URL ?? '';

/**
 * MSW mock with the fictional resort: explicit VITE_API_MOCK, or on when no API URL is configured.
 * Read as literal import.meta.env.* so Vite folds it and drops the mock from API builds.
 */
export const MOCK: boolean = import.meta.env.VITE_API_MOCK === 'true' || (import.meta.env.VITE_API_MOCK === undefined && !import.meta.env.VITE_API_BASE_URL);

export const config = {
  /** Vite base ("/" or "/<repo>/" on GitHub Pages); routes are relative to it. */
  basePath: import.meta.env.BASE_URL,
  apiBaseUrl,
  mock: MOCK,
  /** Origin that relative C5 asset URLs (models, plans) resolve against. */
  assetBaseUrl: (import.meta.env.VITE_ASSET_BASE_URL as string | undefined) || import.meta.env.BASE_URL,
  defaultSlug: (import.meta.env.VITE_DEFAULT_SLUG as string | undefined) || 'resort-demo',
} as const;
