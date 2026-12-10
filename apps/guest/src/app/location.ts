import { useCallback, useMemo, useSyncExternalStore } from 'react';
import { FILTER_PARAMS, parseSearchParams, toSearchParams, type SearchState } from '@resort3d/domain';
import { config } from '../config';

/** Minimal router: `<base>/:slug` + query string. History API only; no router dependency (KISS). */
const NAV_EVENT = 'r3d:navigate';
const DOMAIN_KEYS = ['checkIn', 'checkOut', 'adults', 'childrenAges', ...FILTER_PARAMS, 'room', 'compare', 'building', 'floor', 'place', 'view', 'lang'];

function subscribe(cb: () => void) {
  window.addEventListener('popstate', cb);
  window.addEventListener(NAV_EVENT, cb);
  return () => {
    window.removeEventListener('popstate', cb);
    window.removeEventListener(NAV_EVENT, cb);
  };
}
const snapshot = () => `${location.pathname}${location.search}`;

export function slugFromPath(pathname: string, basePath: string = config.basePath): string | null {
  const rest = pathname.startsWith(basePath) ? pathname.slice(basePath.length) : pathname.replace(/^\//, '');
  const first = rest.split('/').filter(Boolean)[0];
  return first && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(first) ? first : null;
}

export function navigate(url: string, opts: { replace?: boolean } = {}): void {
  if (opts.replace) history.replaceState(null, '', url);
  else history.pushState(null, '', url);
  window.dispatchEvent(new Event(NAV_EVENT));
}

/** Keeps non-domain params (perf=1, mockScenario) when rewriting the domain ones. */
export function mergeSearch(current: string, state: SearchState): string {
  const params = new URLSearchParams(current);
  for (const k of DOMAIN_KEYS) params.delete(k);
  const domain = toSearchParams(state);
  const merged = new URLSearchParams([...domain, ...params]);
  const s = merged.toString().replace(/%2C/g, ',');
  return s ? `?${s}` : '';
}

export function useLocationState() {
  const snap = useSyncExternalStore(subscribe, snapshot, snapshot);
  const [pathname, search] = useMemo(() => {
    const i = snap.indexOf('?');
    return i === -1 ? [snap, ''] : [snap.slice(0, i), snap.slice(i)];
  }, [snap]);
  const slug = slugFromPath(pathname);
  const state = useMemo(() => parseSearchParams(new URLSearchParams(search), todayIso()), [search]);
  const update = useCallback(
    (patch: Partial<SearchState>, opts: { replace?: boolean } = {}) => {
      const next = { ...parseSearchParams(new URLSearchParams(location.search), todayIso()), ...patch };
      navigate(`${location.pathname}${mergeSearch(location.search, next)}`, opts);
    },
    [],
  );
  return { slug, state, search, update };
}

/** Today in the resort time zone would come from C3 (timezone); America/Sao_Paulo for the MVP. */
export function todayIso(timeZone = 'America/Sao_Paulo'): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}
