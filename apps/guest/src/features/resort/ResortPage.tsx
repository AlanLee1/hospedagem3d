import { keepPreviousData, useQuery, type UseQueryResult } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { ApiProblemError, type BoardType, type GuestApi, type PublicResort } from '@resort3d/api-client';
import {
  buildCategoryList,
  canUse3d,
  changedFilters,
  chooseQuality,
  MAX_COMPARED,
  toggleCompared,
  computeRoomStates,
  countByState,
  defaultViewMode,
  dominantView,
  EMPTY_FILTERS,
  filterItems,
  floorById,
  floorSummaries,
  isOutsideFilters,
  isSoldOut,
  matchingCount,
  nearestBuilding,
  nextAvailableRoom,
  nightlyPriceOfRoom,
  roomById,
  roomByNumber,
  sanitizeFilters,
  toStaySearch,
  totalPriceOfRoom,
  type Filters,
  type Stay,
  type ViewMode,
} from '@resort3d/domain';
import { resolveLanguage } from '@resort3d/i18n';
import { detectCapabilities, type DeviceCapabilities, type SceneLoadError } from '@resort3d/scene';
import { applyTheme, Button, Skeleton, StateView, StatusBanner } from '@resort3d/ui';
import { track } from '../../app/analytics';
import { useAnnounce } from '../../app/announcer';
import { I18nProvider, useI18n } from '../../app/i18n';
import { todayIso, useLocationState } from '../../app/location';
import { clearBottom } from '../../app/scrollClearance';
import { config } from '../../config';
import { SelectionActionBar } from '../explore/ActionBar';
import { CategoryList } from '../explore/CategoryList';
import { FloorPlanView } from '../explore/FloorPlanView';
import { FloorSelector } from '../explore/FloorSelector';
import { AppHeader } from '../explore/Header';
import { floorName, guestsText, planOptions, unavailableText, viewName } from '../explore/labels';
import { RoomStateLegend } from '../explore/Legend';
import { focusedBuilding, SceneLabels } from '../explore/SceneLabels';
import { PlaceChips, poiLabel, type Place } from '../explore/PlaceChips';
import { createThreeScene, SceneView, type FocusRequest, type SceneFactory } from '../explore/SceneView';
import { SearchSummary } from '../explore/SearchSummary';
import { ViewModeSwitch, type ThreeStatus } from '../explore/ViewModeSwitch';
import { ActiveFilters } from '../search/ActiveFilters';
import { availabilityQueryOptions } from '../search/availability';
import { FilterSheet, FilterSidePanel } from '../search/FilterPanel';
import { NOT_RECORDED } from '../search/notRecorded';
import { BookingSummary } from '../decide/BookingSummary';
import { clearMarker, isExpired, readMarker } from '../handoff/marker';
import { ReturnBanner } from '../handoff/ReturnBanner';
import { ShareSheet } from '../share/ShareSheet';
import { shareUrl } from '../share/shareUrl';
import { CompareTray } from '../decide/CompareTray';
import { CompareView } from '../decide/CompareView';
import { RoomCard } from '../decide/RoomCard';
import { StaySearchForm } from '../search/StaySearchForm';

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
  // Filter values this resort does not know are ignored.
  const filters = useMemo(
    () => (resort ? sanitizeFilters(state.filters, { categoryIds: resort.categories.map((c) => c.id), poiIds: resort.pois.map((p) => p.id) }) : state.filters),
    [resort, state.filters],
  );
  const filterCount = filterItems(filters).length;
  const staySearch = useMemo(() => toStaySearch(state.stay, filters), [state.stay, filters]);
  const needsResort = filters.categoryIds.length > 0 || filters.near.length > 0;
  const availabilityQuery = useQuery({
    ...availabilityQueryOptions(api, slug, lang, staySearch),
    enabled: !!staySearch && (!!resort || !needsResort),
    // Rooms and prices stay on screen while the next search runs (C2 "Atualizando").
    placeholderData: keepPreviousData,
  });
  const availability = staySearch ? availabilityQuery.data ?? null : null;
  const updating = !!staySearch && availabilityQuery.isFetching && availabilityQuery.isPlaceholderData;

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
  // `compare` from the URL: unknown ids and the 4th on are ignored.
  const compared = useMemo(
    () => (manifest ? state.compare.filter((id) => roomById(manifest, id)).slice(0, MAX_COMPARED) : []),
    [manifest, state.compare],
  );
  const states = useMemo(
    () => computeRoomStates({ roomIds, availability, selectedRoomId: selectedRoom?.roomId ?? null, comparedRoomIds: compared }),
    [roomIds, availability, selectedRoom, compared],
  );
  const counts = countByState(states);
  const categories = useMemo(() => resort?.categories ?? [], [resort]);
  const options = useMemo(() => planOptions({ i18n, categories, availability, comparedRoomIds: compared }), [i18n, categories, availability, compared]);

  // ---------- decide (S3) ----------
  // lg+ shows the card of the selected room; sm/md opens it on request (and from a shared link).
  const [cardOpen, setCardOpen] = useState(() => !!state.room);
  useEffect(() => {
    if (!state.room) setCardOpen(false);
  }, [state.room]);
  const [compareOpen, setCompareOpen] = useState(false);
  const [board, setBoard] = useState<BoardType | null>(null);
  // Back from the resort's checkout (S4): the mark of the handoff of this session; the state itself comes from the URL.
  const [returnMark] = useState(() => readMarker(slug));
  const [returned, setReturned] = useState(() => !!returnMark);
  const [booking, setBooking] = useState<{ roomId: string; board: BoardType | null; startExpired?: boolean } | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const toggleCompare = (roomId: string) => update({ compare: toggleCompared(compared, roomId) });
  // A shared link has no `floor`: closing keeps the plan where the room is, so its marker stays (S3-QA-D09).
  const keepFloor = state.floor ? null : (selectedRoom?.floorId ?? null);
  // A page restored from the bfcache after the checkout (browser back) is also a return.
  useEffect(() => {
    const onShow = (e: PageTransitionEvent) => e.persisted && !!readMarker(slug) && setReturned(true);
    window.addEventListener('pageshow', onShow);
    return () => window.removeEventListener('pageshow', onShow);
  }, [slug]);
  // With the link expired and the room back from the URL, the summary reopens saying so.
  const reopened = useRef(false);
  useEffect(() => {
    if (reopened.current || !returnMark || !isExpired(returnMark.expiresAt) || !manifest || !state.room) return;
    const room = roomByNumber(manifest, state.room);
    if (!room) return;
    reopened.current = true;
    setBooking({ roomId: room.roomId, board: returnMark.board, startExpired: true });
  }, [returnMark, manifest, state.room]);
  const dismissReturn = () => {
    clearMarker();
    setReturned(false);
  };
  const closeCard = useCallback(() => update({ room: null, ...(keepFloor ? { floor: keepFloor } : {}) }), [update, keepFloor]);

  // ---------- search and filters (URL is the source of truth) ----------
  const [searchOpen, setSearchOpen] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const apiProblem = staySearch && availabilityQuery.error instanceof ApiProblemError ? availabilityQuery.error : null;
  const badRequest = apiProblem?.status === 400 ? apiProblem.problem : null;
  // The form stays open (button loading) until the answer; a 400 keeps it open on the field.
  useEffect(() => {
    if (!submitted || availabilityQuery.isFetching) return;
    setSubmitted(false);
    if (!badRequest) setSearchOpen(false);
  }, [submitted, availabilityQuery.isFetching, badRequest]);
  const closeSearch = () => {
    setSubmitted(false);
    setSearchOpen(false);
  };
  const submitSearch = (stay: Stay) => {
    const before = state.stay;
    if (!before || before.checkIn !== stay.checkIn || before.checkOut !== stay.checkOut) track('filter_changed', lang, { filter: 'dates' });
    if (!before || before.adults !== stay.adults || String(before.childrenAges) !== String(stay.childrenAges)) track('filter_changed', lang, { filter: 'occupancy' });
    setSubmitted(true);
    update({ stay, invalidParams: false });
  };
  const setFilters = (next: Filters) => {
    for (const filter of changedFilters(filters, next)) track('filter_changed', lang, { filter });
    update({ filters: next });
  };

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
  // Without dates there is no action bar on sm/md: the tap itself opens the card (S3-QA-D05).
  const tapRoom = (roomId: string, source: '3d' | '2d') => {
    pickRoom(roomId, source);
    if (!state.stay) setCardOpen(true);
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
  const [showPlanAnyway, setShowPlanAnyway] = useState<string | null>(null);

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
          title={t(loadError instanceof ApiProblemError && loadError.code === 'service-unavailable' ? 'state.serviceError.title' : 'state.engineError.title')}
          text={t(loadError instanceof ApiProblemError && loadError.code === 'service-unavailable' ? 'state.serviceError.text' : 'state.engineError.text')}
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

  const notRecorded = apiProblem?.code === 'mock-not-recorded';
  const searchError = staySearch && availabilityQuery.error && !notRecorded && !badRequest ? availabilityQuery.error : null;
  const serviceDown = searchError instanceof ApiProblemError && searchError.code === 'service-unavailable';
  const occupancyExceeded = !!availability?.categories.length && availability.categories.every((c) => c.unavailableReason === 'occupancy-exceeded');
  const noAvailability =
    !!availability && !availability.rooms.some((r) => r.available) && availability.categories.some((c) => c.unavailableReason === 'sold-out');
  const stayKey = JSON.stringify(state.stay);
  const noMatch = !!availability && filterCount > 0 && availability.rooms.some((r) => r.available) && matchingCount(availability) === 0;
  // A sold-out room has no price in the action bar either (S3-QA-D01).
  const selectedSoldOut = !!selectedRoom && isSoldOut(selectedRoom.roomId, availability);
  const selectedNightly = selectedRoom && !selectedSoldOut ? nightlyPriceOfRoom(selectedRoom.categoryId, availability) : null;
  const selectedTotal = selectedRoom && !selectedSoldOut ? totalPriceOfRoom(selectedRoom.categoryId, availability) : null;
  const selection = selectedRoom
    ? {
        number: selectedRoom.number,
        price: selectedNightly ? i18n.money(selectedNightly) : null,
        total: selectedTotal ? i18n.money(selectedTotal) : null,
        unavailable: selectedSoldOut ? unavailableText(i18n, selectedRoom.categoryId, availability) : null,
        outsideFilters: isOutsideFilters(selectedRoom.roomId, availability),
      }
    : null;
  // Why there is no price yet. "Choose the dates" is only true without dates (S3-QA-D04).
  const noPriceText = availability
    ? null
    : !state.stay
      ? t('state.noDates.text').replaceAll('**', '')
      : availabilityQuery.isError
        ? t(serviceDown ? 'state.serviceError.title' : 'state.engineError.title')
        : t('state.loading.prices', { dates: i18n.dates(state.stay.checkIn, state.stay.checkOut) });
  const floors = floor ? floorSummaries(manifest, floor.buildingId, states) : [];
  const building = manifest.buildings.find((b) => b.id === floor?.buildingId);
  const planLabel = building && floor ? t('plan.a11y', { building: building.label, floor: floorName(i18n, floor.level) }) : '';
  const floorView = floor ? dominantView(categories, manifest, floor.id) : null;
  const floorTitle = !floor
    ? ''
    : floorView
      ? t('plan.title', { floor: floorName(i18n, floor.level), view: viewName(i18n, floorView) })
      : floorName(i18n, floor.level);
  const floorHasFree = floor ? floors.find((f) => f.id === floor.id)?.hasAvailable ?? false : false;
  const poiFooter = state.place && floor
    ? (() => {
        const minutes = Math.min(...manifest.rooms.filter((r) => r.floorId === floor.id).map((r) => r.walkingMinutes[state.place!] ?? Infinity));
        return Number.isFinite(minutes) ? t('plan.walkTo', { poi: poiLabel(manifest, state.place, lang), minutes }) : null;
      })()
    : null;

  const noMatchBanner = noMatch ? (
    <StatusBanner
      tone="info"
      text={`**${t('state.noMatch.title')}.** ${t('state.noMatch.text')}`}
      action={<Button variant="link" onClick={() => setFilters(EMPTY_FILTERS)}>{t('filters.clear')}</Button>}
      testId="banner-no-match"
    />
  ) : null;

  let body: ReactNode;
  let fullState = true;
  if (searchError) {
    body = (
      <StateView
        icon="!"
        title={t(serviceDown ? 'state.serviceError.title' : 'state.engineError.title')}
        text={t(serviceDown ? 'state.serviceError.text' : 'state.engineError.text')}
        primary={<Button onClick={() => void availabilityQuery.refetch()} loading={availabilityQuery.isFetching}>{t('state.engineError.retry')}</Button>}
        footnote={t('state.engineError.code', { code: searchError instanceof ApiProblemError ? searchError.code : 'network' })}
        testId={serviceDown ? 'state-service-error' : 'state-engine-error'}
      />
    );
  } else if (occupancyExceeded && state.stay) {
    body = (
      <StateView
        icon="×"
        title={t('state.occupancyExceeded.title')}
        text={t('state.occupancyExceeded.text', { guests: guestsText(i18n, state.stay) })}
        primary={<Button onClick={() => setSearchOpen(true)}>{t('search.form.choose')}</Button>}
        testId="state-occupancy-exceeded"
      />
    );
  } else if (noAvailability && showPlanAnyway !== stayKey && state.stay) {
    body = (
      <StateView
        icon="×"
        title={t('state.noAvailability.title')}
        text={t('state.noAvailability.text', { guests: guestsText(i18n, state.stay), dates: i18n.datesLong(state.stay.checkIn, state.stay.checkOut) })}
        primary={<Button onClick={() => setSearchOpen(true)}>{t('state.noAvailability.changeDates')}</Button>}
        secondary={<Button variant="secondary" onClick={() => setShowPlanAnyway(stayKey)}>{t('state.noAvailability.showPlan')}</Button>}
        testId="state-no-availability"
      />
    );
  } else {
    fullState = false;
    body = (
      <>
        {updating ? (
          <div className="r3d-updating">
            <progress aria-label={t('state.loading.results')} />
            <p role="status" className="r3d-loading">{t('state.loading.results')}</p>
          </div>
        ) : null}
        {view === 'list' ? null : noMatchBanner}
        {/* Places only move the plan and the 3D camera; the list has no use for them. */}
        {view === 'list' ? null : <PlaceChips manifest={manifest} active={activePlace} onSelect={selectPlace} onScene={sceneVisible} />}
        {view === 'list' && state.stay && pricesLoading && !availability ? (
          <Skeleton variant="list" label={t('state.loading.prices', { dates: i18n.dates(state.stay.checkIn, state.stay.checkOut) })} />
        ) : view === 'list' ? (
          <CategoryList
            manifest={manifest}
            entries={buildCategoryList(categories, manifest, states, availability)}
            states={states}
            compared={compared}
            selectedRoomId={selectedRoom?.roomId ?? null}
            onDetails={(roomId) => {
              pickRoom(roomId, 'list');
              setCardOpen(true);
            }}
            onToggleCompare={toggleCompare}
            availability={availability}
            filtered={filterCount > 0}
            stale={!!availability?.stale}
            notice={noMatchBanner}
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
              {pricesLoading && state.stay && !availability ? (
                <p role="status" className="r3d-loading">{t('state.loading.prices', { dates: i18n.dates(state.stay.checkIn, state.stay.checkOut) })}</p>
              ) : null}
              <FloorPlanView
                manifest={manifest}
                states={states}
                floorId={floor?.id ?? null}
                selectedRoomId={selectedRoom?.roomId ?? null}
                options={options}
                onPick={(id) => tapRoom(id, '2d')}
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
                onPick={(id) => tapRoom(id, '3d')}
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
                    onPickRoom={(id) => tapRoom(id, '3d')}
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

  const summary = (variant: 'compact' | 'fields') => (
    <SearchSummary
      stay={state.stay}
      variant={variant}
      loading={availabilityQuery.isFetching}
      onChange={() => setSearchOpen(true)}
      onUpdate={() => void availabilityQuery.refetch()}
    />
  );
  const filterData = { resort, manifest, nearThresholdMinutes: availability?.nearThresholdMinutes ?? null };
  const sidePanel = desktop && !fullState;
  const cardRoom = selectedRoom && !fullState && (desktop || cardOpen) ? selectedRoom : null;
  const comparedRooms = compared.map((id) => roomById(manifest, id)!);
  // Below lg the tray sits inside `.r3d-bottom`, which is the stuck bar there.
  const tray = comparedRooms.length ? (
    <CompareTray ref={desktop ? clearBottom : undefined} rooms={comparedRooms} onRemove={toggleCompare} onOpen={() => setCompareOpen(true)} />
  ) : null;
  const actionBar = state.stay && !searchError ? (
    <SelectionActionBar
      selection={selection}
      loading={availabilityQuery.isFetching}
      stale={!!availability?.stale}
      filterCount={filterCount}
      onFilters={() => setFiltersOpen(true)}
      onCta={() => (selection && !fullState ? setCardOpen(true) : changeView('list'))}
    />
  ) : null;
  // On phones the card is a modal sheet over the page banners: the ReturnBanner goes inside it.
  const returnInSheet = !desktop && !!cardRoom;
  const returnBanner = <ReturnBanner refreshing={availabilityQuery.isFetching} onRefresh={() => void availabilityQuery.refetch()} onDismiss={dismissReturn} />;
  const bookingRoom = booking ? roomById(manifest, booking.roomId) : null;

  return (
    <div className="r3d-page" data-view={view}>
      <AppHeader
        resort={resort}
        homeHref={`${config.basePath}${slug}`}
        onHome={goHome}
        onLanguage={(l) => update({ lang: l })}
        onOpenList={() => changeView('list')}
        onShare={() => setShareOpen(true)}
        demo={DEMO_SLUGS.has(slug)}
        search={desktop ? summary('fields') : null}
      />
      <main className={`r3d-main${sidePanel ? ' r3d-main--filters' : ''}${desktop && cardRoom ? ' r3d-main--card' : ''}`}>
        {sidePanel ? (
          <FilterSidePanel
            data={filterData}
            filters={filters}
            count={availability ? matchingCount(availability) : null}
            counting={availabilityQuery.isFetching}
            disabled={!state.stay}
            onChange={setFilters}
          />
        ) : null}
        <div className="r3d-center">
          <div className="r3d-banners">
            {returned && !returnInSheet ? returnBanner : null}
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
            {availability?.stale && !searchError ? (
              <StatusBanner
                tone="warn"
                text={t('state.stale.text', { dates: i18n.dateTime(availability.quotedAt, resort.timezone) })}
                action={<Button variant="link" onClick={() => void availabilityQuery.refetch()}>{t('state.stale.retry')}</Button>}
                testId="banner-stale"
              />
            ) : null}
            {notRecorded ? (
              <StatusBanner
                tone="warn"
                text={NOT_RECORDED[lang]}
                action={filterCount ? <Button variant="link" onClick={() => setFilters(EMPTY_FILTERS)}>{t('filters.clear')}</Button> : undefined}
                testId="banner-not-recorded"
              />
            ) : null}
            {badRequest && !searchOpen ? (
              <StatusBanner
                tone="warn"
                text={t('search.error.generic')}
                action={<Button variant="link" onClick={() => setSearchOpen(true)}>{t('search.form.choose')}</Button>}
                testId="banner-bad-search"
              />
            ) : null}
          </div>
          {desktop ? null : summary('compact')}
          <ViewModeSwitch
            value={view}
            onChange={changeView}
            threeDAvailable={can3d}
            threeStatus={mount3d ? threeStatus : { phase: 'idle' }}
            onCancel3d={() => update({ view: 'plan' })}
            variant={desktop ? 'two' : 'three'}
          />
          <ActiveFilters resort={resort} filters={filters} onChange={setFilters} />
          {body}
          {desktop ? tray : null}
        </div>
        {cardRoom ? (
          <RoomCard
            key={cardRoom.roomId}
            api={api}
            slug={slug}
            resort={resort}
            room={cardRoom}
            availability={availability}
            noPriceText={noPriceText}
            variant={desktop ? 'panel' : 'sheet'}
            board={board}
            compared={compared}
            onBoard={setBoard}
            onToggleCompare={toggleCompare}
            onBook={() => setBooking({ roomId: cardRoom.roomId, board })}
            onShare={() => setShareOpen(true)}
            notice={returned && returnInSheet ? returnBanner : undefined}
            onShowOnPlan={() => {
              setCardOpen(false);
              if (view !== 'plan') changeView('plan');
              update({ floor: cardRoom.floorId });
              requestFocus({ kind: 'room', id: cardRoom.roomId });
            }}
            onNext={goNext}
            onNotFound={closeCard}
            onClose={closeCard}
          />
        ) : null}
      </main>
      {desktop ? (
        actionBar
      ) : tray || actionBar ? (
        <div ref={clearBottom} className="r3d-bottom">
          {tray}
          {actionBar}
        </div>
      ) : null}
      {compareOpen && comparedRooms.length >= 2 ? (
        <CompareView
          api={api}
          slug={slug}
          resort={resort}
          rooms={comparedRooms}
          availability={availability}
          noPriceText={noPriceText}
          variant={desktop ? 'modal' : 'full'}
          onRemove={(roomId) => {
            // Fewer than two rooms: the comparison closes.
            if (comparedRooms.length <= 2) setCompareOpen(false);
            toggleCompare(roomId);
          }}
          onBook={(roomId, chosen) => setBooking({ roomId, board: chosen })}
          onClose={() => setCompareOpen(false)}
        />
      ) : null}
      {bookingRoom && state.stay && availability ? (
        <BookingSummary
          api={api}
          slug={slug}
          sameTab={!desktop}
          startExpired={!!booking!.startExpired}
          onSeeOtherRooms={() => {
            setBooking(null);
            closeCard();
            changeView('list');
          }}
          onChangeSearch={() => {
            setBooking(null);
            setSearchOpen(true);
          }}
          resort={resort}
          room={bookingRoom}
          stay={state.stay}
          availability={availability}
          board={booking!.board}
          variant={desktop ? 'modal' : 'sheet'}
          onClose={() => setBooking(null)}
          onRefreshPrices={() => void availabilityQuery.refetch()}
          restoreFocus={() => document.querySelector<HTMLElement>('[data-testid="room-card"] h2')}
        />
      ) : null}
      {shareOpen ? (
        <ShareSheet
          resortName={resort.name}
          room={state.room}
          variant={desktop ? 'popover' : 'sheet'}
          url={shareUrl({
            slug,
            lang,
            room: state.room,
            stay: state.stay,
            apiBaseUrl: config.apiBaseUrl,
            mock: config.mock,
            origin: location.origin,
            basePath: config.basePath,
          })}
          onClose={() => setShareOpen(false)}
        />
      ) : null}
      {searchOpen ? (
        <StaySearchForm
          stay={state.stay}
          today={todayIso(resort.timezone)}
          variant={desktop ? 'popover' : 'sheet'}
          loading={submitted && availabilityQuery.isFetching}
          problem={badRequest}
          onSubmit={submitSearch}
          onClose={closeSearch}
        />
      ) : null}
      {filtersOpen && state.stay && !desktop ? (
        <FilterSheet
          data={filterData}
          filters={filters}
          stay={state.stay}
          api={api}
          slug={slug}
          lang={lang}
          onClose={() => setFiltersOpen(false)}
          onApply={(next) => {
            setFilters(next);
            setFiltersOpen(false);
          }}
        />
      ) : null}
    </div>
  );
}
