import { lazy, Suspense, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { loadDataSet, mergeCoaches, mergeVenues, type DataSet } from './core/data';
import { localCoaches, localVenues, persistStorage, saveLocalCoach, saveLocalVenue } from './core/store';
import { cleanCoaches, cleanVenues } from './core/validate';
import type { Coach, Lang, ListedCoach, ListedVenue, Venue } from './core/types';
import { initialLang, LangContext, makeT } from './i18n';
import { go, goBack, replaceRoute, shareOrCopy, useRoute } from './router';
import { UiIcon, useToast } from './ui/bits';
import { FilterSheet, QuickChips, VenueList } from './ui/Browse';
import { activeCount, applyFilters, EMPTY_FILTERS, filtersFromLink, type Filters } from './core/filters';
import { isFavorite } from './core/favorites';
import { MenuPage, SavedPage } from './ui/Menu';
import { SearchBox } from './ui/SearchBox';
import { countPending, currentModerator, hasStoredLogin, onlineEnabled } from './core/online';
import { MapView } from './ui/MapView';
import { PlaceCards } from './ui/PlaceCards';
import { locate, type Near } from './ui/near';
import { VenueDetail } from './ui/VenueDetail';

/**
 * Loads a page on demand. After a new version is published, a page opened earlier asks for file
 * names that no longer exist: then reload once to get the new version (instead of a blank page).
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function lazyPage<T extends React.ComponentType<any>>(load: () => Promise<T>) {
  return lazy(async () => {
    try {
      const component = await load();
      sessionStorage.removeItem('sportmaps.reloaded');
      return { default: component };
    } catch (e) {
      if (!sessionStorage.getItem('sportmaps.reloaded')) {
        sessionStorage.setItem('sportmaps.reloaded', '1');
        location.reload();
        return new Promise<never>(() => {}); // the page is reloading
      }
      throw e;
    }
  });
}

// Pages most visits never open load on demand, so the map appears sooner.
const CoachForm = lazyPage(() => import('./ui/Coaches').then((m) => m.CoachForm));
const CoachList = lazyPage(() => import('./ui/Coaches').then((m) => m.CoachList));
const CoachPage = lazyPage(() => import('./ui/Coaches').then((m) => m.CoachPage));
const DataPage = lazyPage(() => import('./ui/DataPage').then((m) => m.DataPage));
const AboutPage = lazyPage(() => import('./ui/Pages').then((m) => m.AboutPage));
const CheckList = lazyPage(() => import('./ui/Pages').then((m) => m.CheckList));
const BatchImport = lazyPage(() => import('./ui/BatchImport').then((m) => m.BatchImport));
const Moderate = lazyPage(() => import('./ui/Moderate').then((m) => m.Moderate));
const Suggest = lazyPage(() => import('./ui/Suggest').then((m) => m.Suggest));
const Report = lazyPage(() => import('./ui/Report').then((m) => m.Report));
const VenueForm = lazyPage(() => import('./ui/VenueForm').then((m) => m.VenueForm));

const NEAR_KEY = 'sportmaps.near';

/** True while the screen matches a media query (kept up to date on resize/rotation). */
function useMedia(query: string): boolean {
  const [on, setOn] = useState(() => window.matchMedia?.(query).matches ?? false);
  useEffect(() => {
    const q = window.matchMedia?.(query);
    if (!q) return;
    const update = () => setOn(q.matches);
    update();
    q.addEventListener('change', update);
    return () => q.removeEventListener('change', update);
  }, [query]);
  return on;
}

function loadNear(): Near | undefined {
  try {
    const n = JSON.parse(localStorage.getItem(NEAR_KEY) ?? 'null') as Near | null;
    return n && typeof n.lat === 'number' && typeof n.lng === 'number' ? n : undefined;
  } catch {
    return undefined;
  }
}

export function App() {
  const [lang, setLangState] = useState<Lang>(initialLang);
  const t = useMemo(() => makeT(lang), [lang]);
  const setLang = (l: Lang) => {
    localStorage.setItem('lang', l);
    setLangState(l);
  };
  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = `${t('appName')} — ${t('tagline')}`;
  }, [lang, t]);

  const route = useRoute();
  const [data, setData] = useState<DataSet>();
  const [drafts, setDrafts] = useState<Venue[]>([]);
  const [coachDrafts, setCoachDrafts] = useState<Coach[]>([]);
  const [filters, setFilters] = useState<Filters>(() => filtersFromLink(location.search));
  const [near, setNearState] = useState<Near | undefined>(loadNear);
  const [listOpen, setListOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [toast, showToast] = useToast();
  const [loadFailed, setLoadFailed] = useState(false);

  const reload = useCallback(async (withData: boolean) => {
    if (withData) {
      try {
        setData(await loadDataSet());
        setLoadFailed(false);
      } catch {
        // No connection and nothing saved yet: say so instead of loading forever.
        setLoadFailed(true);
      }
    }
    try {
      setDrafts(cleanVenues(await localVenues()));
      setCoachDrafts(cleanCoaches(await localCoaches()));
    } catch {
      setDrafts([]);
      setCoachDrafts([]);
    }
  }, []);

  useEffect(() => {
    void reload(true);
    void persistStorage();
  }, [reload]);

  const coaches = useMemo(() => (data ? mergeCoaches(data.coaches, coachDrafts) : []), [data, coachDrafts]);
  const venues = useMemo(() => (data ? mergeVenues(data, drafts, coaches) : []), [data, drafts, coaches]);
  const draftCount = drafts.length + coachDrafts.length;
  // Saving a favourite changes what the "Saved places" filter shows.
  const [favTick, setFavTick] = useState(0);
  useEffect(() => {
    const on = () => setFavTick((n) => n + 1);
    window.addEventListener('sportmaps-favorites', on);
    return () => window.removeEventListener('sportmaps-favorites', on);
  }, []);
  // Typing in the search box stays instant: the list and map catch up a moment later.
  const shownFilters = useDeferredValue(filters);
  const visible = useMemo(() => applyFilters(venues, shownFilters, near), [venues, shownFilters, near, favTick]); // eslint-disable-line
  const isPhone = useMedia('(max-width: 800px)');
  const filtering = !!filters.q || activeCount(filters) > 0;
  const selectedId = route.name === 'venue' || (route.name === 'pin' && !isPhone) ? route.id : undefined;
  const selected = venues.find((v) => v.id === selectedId);
  // On a phone a tap on the map shows a card first; the whole page opens from there.
  const cardId = route.name === 'pin' && isPhone && visible.some((v) => v.id === route.id) ? route.id : undefined;

  // The chosen point stays on this device only (localStorage), so the app reopens "near me".
  const setNear = (n: Near | undefined, openList = false) => {
    setNearState(n);
    if (!n && filters.radius) setFilters((f) => ({ ...f, radius: 0 }));
    if (n) localStorage.setItem(NEAR_KEY, JSON.stringify(n));
    else localStorage.removeItem(NEAR_KEY);
    if (n && openList) setListOpen(true);
  };
  const locateMe = () => locate((n) => setNear(n), () => showToast(t('geoDenied')));

  // If location access was granted before, open straight at the user's current position.
  useEffect(() => {
    if (near?.label) return;
    void navigator.permissions
      ?.query({ name: 'geolocation' })
      .then((p) => {
        if (p.state === 'granted') locate((n) => setNear(n, false), () => {});
      })
      .catch(() => {});
    // once, on start
  }, []); // eslint-disable-line

  const remove = async (v: ListedVenue, goHome = true) => {
    if (!confirm(v.source === 'osm' ? t('confirmHide') : t('confirmDelete'))) return;
    const { status: _s, haystack: _h, ...plain } = v;
    await saveLocalVenue({ ...plain, deleted: true, updatedAt: new Date().toISOString() });
    await reload(false);
    if (goHome) replaceRoute('/');
  };

  const removeCoach = async (c: ListedCoach) => {
    if (!confirm(t('confirmDeleteCoach'))) return;
    const { status: _s, haystack: _h, ...plain } = c;
    await saveLocalCoach({ ...plain, deleted: true, updatedAt: new Date().toISOString() });
    await reload(false);
    replaceRoute('/coaches');
  };

  const share = async (url: string, title?: string) => {
    if ((await shareOrCopy(url, title)) === 'copied') showToast(t('linkCopied'));
  };

  // Keep the list where it was while a venue is open: same filters, same scroll position.
  const sideRef = useRef<HTMLElement>(null);
  const listScroll = useRef(0);
  const openVenue = (id: string) => {
    if (!selectedId && sideRef.current) listScroll.current = sideRef.current.scrollTop;
    go(`/v/${encodeURIComponent(id)}`);
  };
  // A filter (or a deleted place) took the chosen card away: back to the plain map.
  const lostCard = !!data && route.name === 'pin' && isPhone && !cardId;
  useEffect(() => {
    if (lostCard) replaceRoute('/');
  }, [lostCard]);
  const openPin = (id: string) => {
    if (!isPhone) return openVenue(id);
    setListOpen(false);
    const path = `/pin/${encodeURIComponent(id)}`;
    // One step back leaves the cards, however many of them were looked through.
    if (route.name === 'pin') replaceRoute(path);
    else go(path);
  };
  useEffect(() => {
    if (!selectedId && sideRef.current) sideRef.current.scrollTop = listScroll.current;
    else if (selectedId && sideRef.current) sideRef.current.scrollTop = 0;
  }, [selectedId]);

  const ctx = useMemo(() => ({ lang, t, setLang }), [lang, t]);
  // Phone bottom menu: everywhere except full-screen forms.
  const browsing = route.name === 'home' || route.name === 'venue' || route.name === 'pin';
  const showTabs = !['add', 'edit', 'coach-add', 'coach-edit', 'suggest', 'report'].includes(route.name);

  // With the online part on, visitors' "+" suggests a place for moderation; the owner (logged in
  // as moderator on this device) keeps adding drafts as before.
  const [isModerator, setIsModerator] = useState(false);
  // Suggestions waiting for review, shown on the Data tab so the owner notices them.
  const [pending, setPending] = useState(0);
  const [reviewTick, setReviewTick] = useState(0);
  // Checked when the app opens, on the Data and moderation pages and after each review — not on
  // every tap on a pin (that would be two network requests each time).
  const modCheck = route.name === 'data' || route.name === 'moderate' ? route.name : 'other';
  useEffect(() => {
    let cancelled = false;
    if (!hasStoredLogin()) {
      setIsModerator(false);
      setPending(0);
      return;
    }
    currentModerator()
      .then(async (m) => {
        const n = m ? await countPending() : 0;
        if (cancelled) return;
        setIsModerator(!!m);
        setPending(n);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [modCheck, reviewTick]);
  const dataBadge = draftCount + pending;
  // Who may edit: the signed-in owner, or whoever keeps drafts here (or runs it without a server).
  const owner = isModerator || !onlineEnabled || draftCount > 0;
  const saved = useMemo(() => venues.filter((v) => isFavorite(v.id)), [venues, favTick]); // eslint-disable-line
  const addPath = onlineEnabled && !isModerator ? '/suggest' : '/add';

  const goList = () => {
    setListOpen(true);
    if (route.name !== 'home') go('/');
  };
  const inMenu = ['menu', 'data', 'check', 'batch', 'moderate', 'about', 'coaches', 'coach'].includes(route.name);
  // Computers only: a phone has the tab bar and the search box right on the map.
  const header = (
    <header className="topbar">
      <a className="brand" href="#/">
        <img src="./icon.svg" alt="" width={30} height={30} />
        <span>
          SportMaps <b>Baku</b>
        </span>
      </a>
      <nav>
        <a href="#/" aria-current={browsing ? 'page' : undefined}>
          {t('map')}
        </a>
        <a href="#/saved" aria-current={route.name === 'saved' ? 'page' : undefined}>
          {t('savedTab')}
          {saved.length > 0 && <span className="count">{saved.length}</span>}
        </a>
        <a href="#/menu" aria-current={inMenu ? 'page' : undefined}>
          {t('menu')}
          {owner && dataBadge > 0 && <span className="count count--alert">{dataBadge}</span>}
        </a>
      </nav>
      <button className="btn btn--primary" onClick={() => go(addPath)}>
        <UiIcon name="plus" /> {t('suggestTitle')}
      </button>
    </header>
  );

  let page: React.ReactNode;
  if (!data && loadFailed)
    page = (
      <div className="empty" role="alert">
        <UiIcon name="offline" size={40} />
        <p>{t('error', { msg: t('offline') })}</p>
        <button className="btn btn--primary" onClick={() => void reload(true)}>
          <UiIcon name="retry" /> {t('retry')}
        </button>
      </div>
    );
  else if (!data)
    page = (
      <div className="loading" role="status" aria-busy="true" aria-label={t('loading')}>
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="skeleton-card">
            <div className="skeleton skeleton-photo" />
            <div className="skeleton-lines">
              <div className="skeleton" />
              <div className="skeleton skeleton--short" />
            </div>
          </div>
        ))}
      </div>
    );
  else if (route.name === 'add' || route.name === 'edit') {
    const initial = route.name === 'edit' ? venues.find((v) => v.id === route.id) : undefined;
    page = (
      <div className="page">
        <VenueForm
          key={route.name === 'edit' ? route.id : 'new'}
          initial={initial}
          venues={venues}
          coaches={coaches}
          districts={data.districts}
          onCancel={() => goBack('/')}
          onSaved={(id) => {
            void reload(false).then(() => {
              showToast(t('saved'));
              replaceRoute(`/v/${encodeURIComponent(id)}`);
            });
          }}
        />
      </div>
    );
  } else if (route.name === 'data')
    page = (
      <DataPage
        drafts={drafts}
        coachDrafts={coachDrafts}
        published={data.published}
        publishedCoaches={data.coaches}
        osmCount={data.osm.length}
        pending={pending}
        onChanged={(d) => void reload(d)}
      />
    );
  else if (route.name === 'coaches') page = <CoachList coaches={coaches} venues={venues} />;
  else if (route.name === 'check') page = <CheckList venues={venues} near={near} onHide={(v) => void remove(v, false)} />;
  else if (route.name === 'suggest') page = <Suggest venues={venues} districts={data.districts} />;
  else if (route.name === 'report') page = <Report key={route.id} venue={venues.find((v) => v.id === route.id)} preset={route.kind} />;
  else if (route.name === 'saved') page = <SavedPage venues={saved} near={near} metro={data.metro} onSelect={openVenue} />;
  else if (route.name === 'menu') page = <MenuPage owner={owner} badge={dataBadge} coachCount={coaches.length} />;
  else if (route.name === 'moderate')
    page = (
      <Moderate
        venues={venues}
        drafts={drafts.length}
        onChanged={() => {
          void reload(true);
          setReviewTick((n) => n + 1);
        }}
      />
    );
  else if (route.name === 'batch') page = <BatchImport venues={venues} districts={data.districts} onDone={() => void reload(false)} />;
  else if (route.name === 'about') page = <AboutPage venues={venues} coaches={coaches} />;
  else if (route.name === 'coach') {
    const c = coaches.find((x) => x.id === route.id);
    page = c ? (
      <CoachPage coach={c} venues={venues} onDelete={(x) => void removeCoach(x)} onShare={(u) => void share(u)} />
    ) : (
      <CoachList coaches={coaches} venues={venues} />
    );
  } else if (route.name === 'coach-add' || route.name === 'coach-edit') {
    const initial = route.name === 'coach-edit' ? coaches.find((x) => x.id === route.id) : undefined;
    page = (
      <CoachForm
        key={initial?.id ?? 'new'}
        initial={initial}
        onSaved={(id) =>
          void reload(false).then(() => {
            showToast(t('saved'));
            replaceRoute(`/coach/${encodeURIComponent(id)}`);
          })
        }
      />
    );
  }
  else
    page = (
      <div className={`browse ${listOpen ? 'browse--list' : ''} ${selected ? 'browse--detail' : ''} ${cardId ? 'browse--card' : ''}`}>
        <aside className="side" ref={sideRef}>
          {selected && (
            <VenueDetail
              venue={selected}
              venues={venues}
              near={near}
              owner={owner || selected.status === 'draft'}
              metro={data.metro}
              coaches={coaches}
              onClose={() => goBack('/')}
              onDelete={(v) => void remove(v)}
              onShare={(url, title) => void share(url, title)}
            />
          )}
          <div className="side-list" hidden={!!selected}>
            <div className="finder">
              <SearchBox
                venues={venues}
                metro={data.metro}
                near={near}
                filters={filters}
                setFilters={setFilters}
                onNear={(n) => setNear(n)}
                onLocate={locateMe}
                onOpen={openVenue}
              />
              <QuickChips venues={venues} filters={filters} setFilters={setFilters} near={near} onLocate={locateMe} onNear={(n) => setNear(n)} onMore={() => setSheetOpen(true)} />
            </div>
            {/* On a phone the list is a separate tab: don't build its rows behind the map. */}
            {(!isPhone || listOpen) && (
              <VenueList venues={visible} userPos={near} metro={data.metro} filtered={filtering} onSelect={openVenue} onLocate={locateMe} onReset={() => setFilters(EMPTY_FILTERS)} />
            )}
          </div>
        </aside>
        {sheetOpen && <FilterSheet venues={venues} filters={filters} setFilters={setFilters} near={near} left={visible.length} onClose={() => setSheetOpen(false)} />}
        <main className="map-area">
          <MapView
            venues={visible}
            selectedId={selectedId ?? cardId}
            cover={!isPhone ? undefined : selectedId ? 'page' : cardId ? 'card' : undefined}
            userPos={near}
            radiusKm={filters.radius}
            onSelect={openPin}
            onClear={() => cardId && goBack('/')}
          />
          {cardId && <PlaceCards venues={visible} id={cardId} near={near} metro={data.metro} onChange={openPin} onOpen={openVenue} />}
          {!selected && !cardId && filtering && (
            <button className="map-count" onClick={goList}>
              {visible.length === 1 && lang === 'en' ? '1 place' : t('venuesCount', { n: visible.length })} <UiIcon name="list" />
            </button>
          )}
          <button className="locate-btn" onClick={locateMe} title={t('nearMe')} aria-label={t('nearMe')}>
            <UiIcon name="locate" size={22} />
          </button>
        </main>
      </div>
    );

  return (
    <LangContext.Provider value={ctx}>
      <div className="app">
        {header}
        <Suspense fallback={<div className="page muted" role="status">{t('loading')}</div>}>{page}</Suspense>
        {showTabs && (
          <nav className="tabbar" aria-label={t('appName')}>
            <button className={browsing && !listOpen ? 'on' : ''} aria-current={browsing && !listOpen ? 'page' : undefined} onClick={() => {
                setListOpen(false);
                if (route.name !== 'home') go('/');
              }}>
              <UiIcon name="map" size={24} />
              {t('map')}
            </button>
            <button
              className={browsing && listOpen ? 'on' : ''}
              aria-current={browsing && listOpen ? 'page' : undefined}
              onClick={goList}
            >
              <UiIcon name="list" size={24} />
              {t('list')}
            </button>
            <button className="tab-add" onClick={() => go(addPath)} aria-label={t('add')}>
              <UiIcon name="plus" size={26} />
            </button>
            <a className={route.name === 'saved' ? 'on' : ''} aria-current={route.name === 'saved' ? 'page' : undefined} href="#/saved">
              <UiIcon name={route.name === 'saved' ? 'heartFilled' : 'heart'} size={24} />
              {t('savedTab')}
            </a>
            <a className={inMenu ? 'on' : ''} aria-current={inMenu ? 'page' : undefined} href="#/menu">
              <UiIcon name="menu" size={24} />
              {t('menu')}
              {owner && dataBadge > 0 && <i className="tab-count">{dataBadge}</i>}
            </a>
          </nav>
        )}
        {/* Always in the page, so screen readers announce new messages. */}
        <div className={`toast ${toast ? 'toast--on' : ''}`} role="status" aria-live="polite">
          {toast}
        </div>
      </div>
    </LangContext.Provider>
  );
}
