import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { ApiProblemError, type GuestApi, type PublicResort } from '@resort3d/api-client';
import {
  buildCategoryList,
  canUse3d,
  chooseQuality,
  computeRoomStates,
  countByState,
  defaultViewMode,
  dominantView,
  floorById,
  floorSummaries,
  nearestBuilding,
  nextAvailableRoom,
  nightlyPriceOfRoom,
  roomById,
  roomByNumber,
  toStaySearch,
  totalPriceOfRoom,
  type ViewMode,
} from '@resort3d/domain';
import { resolveLanguage } from '@resort3d/i18n';
import { detectCapabilities, type DeviceCapabilities, type SceneLoadError } from '@resort3d/scene';
import { applyTheme, Button, Skeleton, StateView, StatusBanner } from '@resort3d/ui';
import { track } from '../../app/analytics';
import { useAnnounce } from '../../app/announcer';
import { I18nProvider, useI18n } from '../../app/i18n';
import { useLocationState } from '../../app/location';
import { config } from '../../config';
import { SelectionActionBar } from '../explore/ActionBar';
import { CategoryList } from '../explore/CategoryList';
import { FloorPlanView } from '../explore/FloorPlanView';
import { FloorSelector } from '../explore/FloorSelector';
import { AppHeader } from '../explore/Header';
import { floorName, planOptions } from '../explore/labels';
import { RoomStateLegend } from '../explore/Legend';
import { focusedBuilding, SceneLabels } from '../explore/SceneLabels';
import { viewLabel } from '../explore/viewLabels';
import { PlaceChips, poiLabel, type Place } from '../explore/PlaceChips';
import { createThreeScene, SceneView, type FocusRequest, type SceneFactory } from '../explore/SceneView';
import { SearchSummary } from '../explore/SearchSummary';
import { ViewModeSwitch, type ThreeStatus } from '../explore/ViewModeSwitch';

const DEMO_SLUGS = new Set(['resort-demo', 'resort-teste']);
const SKELETON_DELAY_MS = 300;
const SLOW_AFTER_MS = 3000;

function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia?.(query);
      mq?.addEventListener('change', cb);
      return () => mq?.removeEventListener('change', cb);
    },
    () => window.matchMedia?.(query).matches ?? false,
    () => false,
  );
}

function useOnline(): boolean {
  return useSyncExternalStore(
    (cb) => {
      window.addEventListener('online', cb);
      window.addEventListener('offline', cb);
      return () => {
        window.removeEventListener('online', cb);
        window.removeEventListener('offline', cb);
      };
    },
    () => navigator.onLine,
    () => true,
  );
}

/** true once `active` has stayed true for `ms` (skeleton after 300 ms, "slow" after 3 s). */
function useAfter(active: boolean, ms: number): boolean {
  const [late, setLate] = useState(false);
  useEffect(() => {
    if (!active) {
      setLate(false);
      return;
    }
    const id = setTimeout(() => setLate(true), ms);
    return () => clearTimeout(id);
  }, [active, ms]);
  return active && late;
}

export interface ResortPageProps {
  slug: string;
  api: GuestApi;
  sceneFactory?: SceneFactory;
  capabilities?: DeviceCapabilities;
}

export function ResortPage({ slug, api, sceneFactory = createThreeScene, capabilities }: ResortPageProps) {
  const { state } = useLocationState();
  const [caps] = useState(() => capabilities ?? detectCapabilities());
  const resortLangs = useRef<{ languages?: ('pt-BR' | 'es' | 'en')[]; defaultLanguage?: 'pt-BR' | 'es' | 'en' }>({});
  const lang = resolveLanguage({
    urlLang: state.lang,
    browserLanguages: typeof navigator === 'undefined' ? [] : navigator.languages,
    resortLanguages: resortLangs.current.languages,
    resortDefault: resortLangs.current.defaultLanguage,
  });
  const resortQuery = useQuery({
    queryKey: ['resort', slug, lang],
    queryFn: ({ signal }) => api.getResort(slug, lang, signal),
    placeholderData: (prev) => prev,
  });
  if (resortQuery.data) resortLangs.current = { languages: resortQuery.data.languages, defaultLanguage: resortQuery.data.defaultLanguage };

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  return (
    <I18nProvider lang={lang}>
      <ResortContent slug={slug} api={api} caps={caps} sceneFactory={sceneFactory} resortQuery={resortQuery} />
    </I18nProvider>
  );
}

function ResortContent(props: {
  slug: string;
  api: GuestApi;
  caps: DeviceCapabilities;
  sceneFactory: SceneFactory;
  resortQuery: UseQueryResult<PublicResort>;
}) {
  const { slug, api, caps, sceneFactory, resortQuery } = props;
  const i18n = useI18n();
  const { t, lang } = i18n;
  const announce = useAnnounce();
  const { state, update } = useLocationState();
  const online = useOnline();
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  const desktop = useMediaQuery('(min-width: 1024px)');
  const resort = resortQuery.data;

  const manifestQuery = useQuery({ queryKey: ['manifest', slug], queryFn: ({ signal }) => api.getSceneManifest(slug, signal) });
  const manifest = manifestQuery.data;
  const staySearch = useMemo(() => toStaySearch(state), [state]);
  const availabilityQuery = useQuery({
    queryKey: ['availability', slug, lang, JSON.stringify(staySearch)],
    queryFn: ({ signal }) => api.searchAvailability(slug, staySearch!, lang, signal),
    enabled: !!staySearch,
  });
  const availability = staySearch ? availabilityQuery.data ?? null : null;

  // Tenant theme on <html> with the C1 contrast fallback; the 404 page keeps the SaaS theme.
  useEffect(() => (resort ? applyTheme(document.documentElement, resort.theme) : undefined), [resort]);

  const can3d = canUse3d(caps);
  const slowFetch = useAfter(resortQuery.isLoading || manifestQuery.isLoading || availabilityQuery.isFetching, SLOW_AFTER_MS);
  const slow = caps.slowNetwork || slowFetch;
  const reportedNoWebgl = useRef(false);
  useEffect(() => {
    if (!can3d && !reportedNoWebgl.current) {
      reportedNoWebgl.current = true;
      track('webgl_unavailable', lang, { reason: caps.webgl2 ? 'blocked' : 'unsupported' }, caps.webgl2);
    }
  }, [can3d, caps.webgl2, lang]);

  const width = typeof window === 'undefined' ? 390 : window.innerWidth;
  const requestedView: ViewMode = state.view ?? defaultViewMode(desktop ? Math.max(width, 1024) : Math.min(width, 1023), can3d, slow);
  const view: ViewMode = requestedView === '3d' && !can3d ? 'plan' : requestedView;

  // ---------- 3D lifecycle ----------
  const [threeStatus, setThreeStatus] = useState<ThreeStatus>({ phase: 'idle' });
  const [sceneError, setSceneError] = useState<SceneLoadError | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [forceLow, setForceLow] = useState(false);
  const mount3d = view === '3d' && can3d && !sceneError && !!manifest;
  const sceneVisible = mount3d && threeStatus.phase === 'ready';
  const quality = forceLow ? 'low' : chooseQuality({ viewportWidth: width, slowNetwork: slow, ...(caps.deviceMemoryGb === undefined ? {} : { deviceMemoryGb: caps.deviceMemoryGb }) });
  const onThreeStatus = useCallback(
    (s: ThreeStatus, error?: SceneLoadError) => {
      setThreeStatus(s);
      if (s.phase === 'ready') announce(t('state.sceneReady'));
      if (s.phase === 'error' && error) {
        setSceneError(error);
        if (error.code === 'context-lost') track('webgl_unavailable', lang, { reason: 'context-lost' }, true);
        update({ view: 'plan' }, { replace: true });
      }
    },
    [announce, t, lang, update],
  );
  const retry3d = () => {
    setSceneError(null);
    setForceLow(true);
    setAttempt((a) => a + 1);
    update({ view: '3d' });
  };

  // ---------- spatial selection (URL is the source of truth) ----------
  const selectedRoom = manifest && state.room ? roomByNumber(manifest, state.room) : null;
  const floor = useMemo(() => {
    if (!manifest) return null;
    if (state.floor && floorById(manifest, state.floor)) return floorById(manifest, state.floor);
    if (selectedRoom) return floorById(manifest, selectedRoom.floorId);
    const b = manifest.buildings.find((x) => x.id === state.building) ?? manifest.buildings[0];
    const lowest = b?.floors.slice().sort((x, y) => x.level - y.level)[0];
    return lowest ? floorById(manifest, lowest.id) : null;
  }, [manifest, state.floor, state.building, selectedRoom]);

  const roomIds = useMemo(() => manifest?.rooms.map((r) => r.roomId) ?? [], [manifest]);
  const states = useMemo(
    () => computeRoomStates({ roomIds, availability, selectedRoomId: selectedRoom?.roomId ?? null }),
    [roomIds, availability, selectedRoom],
  );
  const counts = countByState(states);
  const categories = useMemo(() => resort?.categories ?? [], [resort]);
  const options = useMemo(() => planOptions({ i18n, categories, availability }), [i18n, categories, availability]);

  const initialFocus = useMemo<FocusRequest | null>(() => {
    if (selectedRoom) return { target: { kind: 'room', id: selectedRoom.roomId }, seq: 0 };
    if (state.place) return { target: { kind: 'poi', id: state.place }, seq: 0 };
    if (state.building) return { target: { kind: 'building', id: state.building }, seq: 0 };
    return null;
    // Only on first render: later moves come from user actions.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [manifest]);
  const [focusRequest, setFocusRequest] = useState<FocusRequest | null>(null);
  const seq = useRef(0);
  const requestFocus = (target: FocusRequest['target']) => setFocusRequest({ target, seq: ++seq.current });

  const pickRoom = (roomId: string, source: '3d' | '2d' | 'list' = view === '3d' ? '3d' : '2d') => {
    if (!manifest) return;
    const room = roomById(manifest, roomId);
    if (!room) return;
    const f = floorById(manifest, room.floorId);
    update({ room: room.number, floor: room.floorId, building: f?.buildingId ?? null, place: null });
    requestFocus({ kind: 'room', id: roomId });
    track('room_viewed', lang, { roomId, categoryId: room.categoryId, source });
  };
  const goHome = () => {
    update({ place: null, building: null, floor: null });
    requestFocus({ kind: 'home' });
  };
  const goNext = () => {
    if (!manifest) return;
    const next = nextAvailableRoom(manifest, states, selectedRoom?.roomId);
    if (next) pickRoom(next.roomId);
  };
  const selectPlace = (p: Place) => {
    if (!manifest) return;
    if (p.kind === 'home') return goHome();
    if (p.kind === 'building') {
      const lowest = manifest.buildings.find((b) => b.id === p.id)?.floors.slice().sort((a, b) => a.level - b.level)[0];
      update({ building: p.id, floor: lowest?.id ?? null, place: null });
      requestFocus({ kind: 'building', id: p.id });
      announce(t('place.focused', { place: manifest.buildings.find((b) => b.id === p.id)?.label ?? p.id }));
      return;
    }
    const near = nearestBuilding(manifest, p.id);
    const lowest = near ? manifest.buildings.find((b) => b.id === near.buildingId)?.floors.slice().sort((a, b) => a.level - b.level)[0] : undefined;
    update({ place: p.id, ...(near ? { building: near.buildingId, floor: lowest?.id ?? null } : {}) });
    requestFocus({ kind: 'poi', id: p.id });
    announce(t('place.focused', { place: poiLabel(manifest, p.id, lang) }));
    track('poi_focused', lang, { poiId: p.id });
  };
  const changeView = (v: ViewMode) => {
    if (v === 'list' && view !== 'list') track('fallback_list_opened', lang, { reason: can3d ? 'user' : 'no-webgl' });
    if (v === '3d') setSceneError(null);
    update({ view: v });
  };
  const activePlace: Place = state.place ? { kind: 'poi', id: state.place } : state.building ? { kind: 'building', id: state.building } : { kind: 'home' };

  // ---------- page-level states ----------
  const showSkeleton = useAfter(resortQuery.isLoading || manifestQuery.isLoading, SKELETON_DELAY_MS);
  const pricesLoading = useAfter(!!staySearch && availabilityQuery.isFetching, SKELETON_DELAY_MS);
  const [showPlanAnyway, setShowPlanAnyway] = useState(false);

  if (resortQuery.error instanceof ApiProblemError && resortQuery.error.status === 404) {
    return (
      <main className="r3d-page r3d-page--plain">
        <StateView icon="?" title={t('state.notFound.title')} text={t('state.notFound.text')} testId="state-not-found" />
      </main>
    );
  }
  const loadError = resortQuery.error ?? manifestQuery.error;
  if (loadError) {
    return (
      <main className="r3d-page r3d-page--plain">
        <StateView
          icon="!"
          title={t('state.engineError.title')}
          text={t('state.engineError.text')}
          primary={<Button onClick={() => void (resortQuery.error ? resortQuery.refetch() : manifestQuery.refetch())}>{t('state.engineError.retry')}</Button>}
          footnote={t('state.engineError.code', { code: loadError instanceof ApiProblemError ? loadError.code : 'network' })}
          testId="state-load-error"
        />
      </main>
    );
  }
  if (!resort || !manifest) {
    return (
      <main className="r3d-page" aria-busy="true">
        {showSkeleton ? <Skeleton variant="plan" label={t('state.loading.plan')} /> : null}
      </main>
    );
  }

  const engineError = staySearch && availabilityQuery.error ? availabilityQuery.error : null;
  const noAvailability = !!availability && !availability.categories.some((c) => c.available);
  const selection = selectedRoom
    ? {
        number: selectedRoom.number,
        price: nightlyPriceOfRoom(selectedRoom.categoryId, availability) ? i18n.money(nightlyPriceOfRoom(selectedRoom.categoryId, availability)!) : null,
        total: totalPriceOfRoom(selectedRoom.categoryId, availability) ? i18n.money(totalPriceOfRoom(selectedRoom.categoryId, availability)!) : null,
      }
    : null;
  const floors = floor ? floorSummaries(manifest, floor.buildingId, states) : [];
  const building = manifest.buildings.find((b) => b.id === floor?.buildingId);
  const planLabel = building && floor ? t('plan.a11y', { building: building.label, floor: floorName(i18n, floor.level) }) : '';
  const floorView = floor ? dominantView(categories, manifest, floor.id) : null;
  const floorTitle = !floor
    ? ''
    : floorView
      ? t('plan.title', { floor: floorName(i18n, floor.level), view: viewLabel(lang, floorView) })
      : floorName(i18n, floor.level);
  const floorHasFree = floor ? floors.find((f) => f.id === floor.id)?.hasAvailable ?? false : false;
  const poiFooter = state.place && floor
    ? (() => {
        const minutes = Math.min(...manifest.rooms.filter((r) => r.floorId === floor.id).map((r) => r.walkingMinutes[state.place!] ?? Infinity));
        return Number.isFinite(minutes) ? t('plan.walkTo', { poi: poiLabel(manifest, state.place, lang), minutes }) : null;
      })()
    : null;

  let body: ReactNode;
  if (engineError) {
    body = (
      <StateView
        icon="!"
        title={t('state.engineError.title')}
        text={t('state.engineError.text')}
        primary={<Button onClick={() => void availabilityQuery.refetch()} loading={availabilityQuery.isFetching}>{t('state.engineError.retry')}</Button>}
        footnote={t('state.engineError.code', { code: engineError instanceof ApiProblemError ? engineError.code : 'network' })}
        testId="state-engine-error"
      />
    );
  } else if (noAvailability && !showPlanAnyway && state.stay) {
    body = (
      <StateView
        icon="×"
        title={t('state.noAvailability.title')}
        text={t('state.noAvailability.text', {
          guests: t('search.summary.adults', { adults: state.stay.adults }),
          dates: i18n.datesLong(state.stay.checkIn, state.stay.checkOut),
        })}
        secondary={<Button variant="secondary" onClick={() => setShowPlanAnyway(true)}>{t('state.noAvailability.showPlan')}</Button>}
        testId="state-no-availability"
      />
    );
  } else {
    body = (
      <>
        {/* Places only move the plan and the 3D camera; the list has no use for them. */}
        {view === 'list' ? null : <PlaceChips manifest={manifest} active={activePlace} onSelect={selectPlace} onScene={sceneVisible} />}
        {view === 'list' && state.stay && pricesLoading && !availability ? (
          <Skeleton variant="list" label={t('state.loading.prices', { dates: i18n.dates(state.stay.checkIn, state.stay.checkOut) })} />
        ) : view === 'list' ? (
          <CategoryList
            manifest={manifest}
            entries={buildCategoryList(categories, manifest, states, availability)}
            totalFree={counts.available + counts.selected}
            hasDates={!!availability}
            onShowOnPlan={(roomId) => {
              pickRoom(roomId, 'list');
              update({ view: 'plan' });
            }}
          />
        ) : (
          <div className="r3d-stage">
            <section className="r3d-plan-card" hidden={sceneVisible} aria-labelledby="r3d-plan-title">
              <div className="r3d-plan-card__head">
                <div>
                  <p className="r3d-eyebrow">{building?.label}</p>
                  <h2 id="r3d-plan-title" className="r3d-title-2">{floorTitle}</h2>
                </div>
                <FloorSelector floors={floors} value={floor?.id ?? null} onChange={(id) => update({ floor: id })} showAvailability={!!availability} />
              </div>
              {pricesLoading && state.stay ? (
                <p role="status" className="r3d-loading">{t('state.loading.prices', { dates: i18n.dates(state.stay.checkIn, state.stay.checkOut) })}</p>
              ) : null}
              <FloorPlanView
                manifest={manifest}
                states={states}
                floorId={floor?.id ?? null}
                selectedRoomId={selectedRoom?.roomId ?? null}
                options={options}
                onPick={(id) => pickRoom(id, '2d')}
                label={planLabel}
              />
              {availability && !floorHasFree ? (
                <div className="r3d-empty-floor">
                  <p>{t('state.emptyFloor.title')}</p>
                  {counts.available > 0 ? <Button variant="link" onClick={goNext}>{t('state.emptyFloor.action')}</Button> : null}
                </div>
              ) : null}
              {poiFooter ? <p className="r3d-plan-card__poi">{poiFooter}</p> : null}
            </section>
            {mount3d ? (
              <SceneView
                manifest={manifest}
                states={states}
                quality={quality}
                visible={sceneVisible}
                reducedMotion={reducedMotion}
                focusRequest={focusRequest ?? initialFocus}
                factory={sceneFactory}
                attempt={attempt}
                onPick={(id) => pickRoom(id, '3d')}
                onStatus={onThreeStatus}
                onHome={goHome}
                onNext={goNext}
                hasAvailable={counts.available > 0}
                overlay={desktop && sceneVisible ? <RoomStateLegend variant="panel" /> : null}
                labels={(host) => (
                  <SceneLabels
                    host={host}
                    manifest={manifest}
                    states={states}
                    options={options}
                    buildingId={focusedBuilding(manifest, (focusRequest ?? initialFocus)?.target)}
                    floorId={floor?.id ?? null}
                    onPickRoom={(id) => pickRoom(id, '3d')}
                    onSelectPoi={(id) => selectPlace({ kind: 'poi', id })}
                  />
                )}
              />
            ) : null}
            {desktop && sceneVisible ? null : <RoomStateLegend variant="inline" />}
          </div>
        )}
      </>
    );
  }

  return (
    <div className="r3d-page" data-view={view}>
      <AppHeader
        resort={resort}
        homeHref={`${config.basePath}${slug}`}
        onHome={goHome}
        onLanguage={(l) => update({ lang: l })}
        onOpenList={() => changeView('list')}
        demo={DEMO_SLUGS.has(slug)}
      />
      <main className="r3d-main">
        <div className="r3d-banners">
          {!online ? <StatusBanner tone="warn" urgent text={t('state.offline.text')} testId="banner-offline" /> : null}
          {!can3d ? <StatusBanner tone="warn" text={t('state.noWebgl.text')} testId="banner-no-webgl" /> : null}
          {sceneError && sceneError.code !== 'aborted' ? (
            <StatusBanner
              tone="warn"
              urgent
              text={t('state.sceneError.text')}
              testId="banner-scene-error"
              action={<Button variant="link" onClick={retry3d}>{t('state.sceneError.retry')}</Button>}
            />
          ) : null}
          {slow && can3d ? <StatusBanner tone="info" text={t('state.slow.text')} testId="banner-slow" /> : null}
          {state.invalidParams ? <StatusBanner tone="info" text={t('search.invalidParams')} testId="banner-invalid-params" /> : null}
          {!state.stay && !state.invalidParams ? <StatusBanner tone="info" text={t('state.noDates.text')} testId="banner-no-dates" /> : null}
        </div>
        <SearchSummary stay={state.stay} />
        <ViewModeSwitch
          value={view}
          onChange={changeView}
          threeDAvailable={can3d}
          threeStatus={mount3d ? threeStatus : { phase: 'idle' }}
          onCancel3d={() => update({ view: 'plan' })}
          variant={desktop ? 'two' : 'three'}
        />
        {body}
      </main>
      {state.stay && !engineError ? (
        <SelectionActionBar selection={selection} loading={availabilityQuery.isFetching} onCta={() => changeView('list')} />
      ) : null}
    </div>
  );
}
