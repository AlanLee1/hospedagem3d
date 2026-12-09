/**
 * Resolves a contract asset URL (C3 `theme.logo.url`, C5 models) against the app's asset base.
 * Root-relative paths ("/assets/…") stay under the base, so they work with GUEST_BASE_PATH (GitHub Pages);
 * absolute and protocol-relative URLs are returned unchanged.
 */
export function resolveAssetUrl(url: string, base: string): string {
  if (/^([a-z][a-z0-9+.-]*:|\/\/)/i.test(url)) return url;
  const b = new URL(base, typeof location === 'undefined' ? 'http://localhost/' : location.href);
  return new URL(url.replace(/^\//, ''), b.href.endsWith('/') ? b.href : `${b.href}/`).href;
}
