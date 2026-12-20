import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { loadDataSet, mergeCoaches, mergeVenues, type DataSet } from './core/data';
import { localCoaches, localVenues, persistStorage, saveLocalCoach, saveLocalVenue } from './core/store';
import { cleanCoaches, cleanVenues } from './core/validate';
import type { Coach, Lang, ListedCoach, ListedVenue, Venue } from './core/types';
import { initialLang, LANGS, LangContext, makeT } from './i18n';
import { go, goBack, replaceRoute, shareOrCopy, useRoute } from './router';
import { useToast } from './ui/bits';
import { applyFilters, EMPTY_FILTERS, FilterBar, VenueList, type Filters } from './ui/Browse';
import { CoachForm, CoachList, CoachPage } from './ui/Coaches';
import { DataPage } from './ui/DataPage';
import { AboutPage, CheckList } from './ui/Pages';
import { BatchImport } from './ui/BatchImport';
import { Moderate } from './ui/Moderate';
import { Suggest } from './ui/Suggest';
import { countPending, currentModerator, hasStoredLogin, onlineEnabled } from './core/online';
import { MapView } from './ui/MapView';
import { locate, NearBar, type Near } from './ui/NearBar';
import { VenueDetail } from './ui/VenueDetail';
import { VenueForm } from './ui/VenueForm';

const NEAR_KEY = 'sportmaps.near';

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
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [near, setNearState] = useState<Near | undefined>(loadNear);
  const [listOpen, setListOpen] = useState(false);
  const [toast, showToast] = useToast();

  const reload = useCallback(async (withData: boolean) => {
    if (withData) setData(await loadDataSet());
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
  const visible = useMemo(() => applyFilters(venues, filters, near), [venues, filters, near, favTick]); // eslint-disable-line
  const selectedId = route.name === 'venue' ? route.id : undefined;
  const selected = venues.find((v) => v.id === selectedId);

  // The chosen point stays on this device only (localStorage), so the app reopens "near me".
  const setNear = (n: Near | undefined, openList = true) => {
    setNearState(n);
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
  useEffect(() => {
    if (!selectedId && sideRef.current) sideRef.current.scrollTop = listScroll.current;
    else if (selectedId && sideRef.current) sideRef.current.scrollTop = 0;
  }, [selectedId]);

  const ctx = useMemo(() => ({ lang, t, setLang }), [lang, t]);
  // Phone bottom menu: everywhere except full-screen forms.
  const browsing = route.name === 'home' || route.name === 'venue';
  const showTabs = !['add', 'edit', 'coach-add', 'coach-edit', 'suggest'].includes(route.name);

  // With the online part on, visitors' "+" suggests a place for moderation; the owner (logged in
  // as moderator on this device) keeps adding drafts as before.
  const [isModerator, setIsModerator] = useState(false);
  // Suggestions waiting for review, shown on the Data tab so the owner notices them.
  const [pending, setPending] = useState(0);
  useEffect(() => {
    if (!hasStoredLogin()) {
      setIsModerator(false);
      setPending(0);
      return;
    }
    void currentModerator().then(
      async (m) => {
        setIsModerator(!!m);
        setPending(m ? await countPending() : 0);
      },
      () => {},
    );
  }, [route.name]);
  const dataBadge = draftCount + pending;
  const addPath = onlineEnabled && !isModerator ? '/suggest' : '/add';

  const header = (
    <header className="topbar">
      <a className="brand" href="#/">
        <img src="./icon.svg" alt="" width={28} height={28} />
        <span>
          <b>SportMaps</b> Baku
        </span>
      </a>
      <div className="spacer" />
      <a className="btn btn--ghost btn--small" href="#/about" title={t('about')} aria-label={t('about')}>
        ⓘ
      </a>
      <a className="btn btn--ghost btn--small hide-sm" href="#/coaches" title={t('coaches')} aria-label={t('coaches')}>
        👤 <span className="hide-sm">{t('coaches')}</span>
      </a>
      <a className="btn btn--ghost btn--small hide-sm" href="#/data" title={t('data')} aria-label={dataBadge ? `${t('data')} (${dataBadge})` : t('data')}>
        🗂 <span className="hide-sm">{t('data')}</span>
        {dataBadge > 0 && <span className={pending ? 'count count--alert' : 'count'}>{dataBadge}</span>}
      </a>
      <select className="lang" value={lang} aria-label={t('language')} onChange={(e) => setLang(e.target.value as Lang)}>
        {LANGS.map((l) => (
          <option key={l.id} value={l.id}>
            {l.label}
          </option>
        ))}
      </select>
    </header>
  );

  let page: React.ReactNode;
  if (!data)
    page = (
      <div className="loading" aria-busy="true" aria-label={t('loading')}>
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
  else if (route.name === 'moderate')
    page = <Moderate venues={venues} drafts={drafts.length} onChanged={() => void reload(true)} />;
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
      <div className={`browse ${listOpen ? 'browse--list' : ''} ${selected ? 'browse--detail' : ''}`}>
        <aside className="side" ref={sideRef}>
          {selected && (
            <VenueDetail
              venue={selected}
              metro={data.metro}
              coaches={coaches}
              onClose={() => goBack('/')}
              onDelete={(v) => void remove(v)}
              onShare={(url, title) => void share(url, title)}
            />
          )}
          <div className="side-list" hidden={!!selected}>
              <NearBar
                near={near}
                radius={filters.radius}
                metro={data.metro}
                onNear={(n) => setNear(n)}
                onRadius={(radius) => setFilters({ ...filters, radius })}
                onError={showToast}
              />
              <FilterBar filters={filters} setFilters={setFilters} />
              <VenueList
                venues={visible}
                userPos={near}
                onSelect={openVenue}
              />
              <button className="fab fab--small map-toggle" onClick={() => setListOpen(false)}>
                🗺 {t('map')}
              </button>
          </div>
        </aside>
        <main className="map-area">
          <MapView venues={visible} selectedId={selectedId} userPos={near} radiusKm={filters.radius} onSelect={openVenue} />
          <div className="fabs">
            <button className="fab fab--small" onClick={locateMe} title={t('nearMe')} aria-label={t('nearMe')}>
              ◎
            </button>
            <button className="fab hide-sm" onClick={() => go(addPath)}>
              ＋ <span>{t('addHere')}</span>
            </button>
          </div>
        </main>
      </div>
    );

  return (
    <LangContext.Provider value={ctx}>
      <div className="app">
        {header}
        {page}
        {showTabs && (
          <nav className="tabbar" aria-label={t('appName')}>
            <button className={browsing && !listOpen ? 'on' : ''} onClick={() => (browsing ? setListOpen(false) : go('/'))}>
              <span aria-hidden="true">🗺</span>
              {t('map')}
            </button>
            <button
              className={browsing && listOpen ? 'on' : ''}
              onClick={() => {
                setListOpen(true);
                if (!browsing) go('/');
              }}
            >
              <span aria-hidden="true">☰</span>
              {t('list')}
            </button>
            <button className="tab-add" onClick={() => go(addPath)} aria-label={t('add')}>
              <span aria-hidden="true">＋</span>
            </button>
            <a className={route.name.startsWith('coach') ? 'on' : ''} href="#/coaches">
              <span aria-hidden="true">👤</span>
              {t('coaches')}
            </a>
            <a className={['data', 'check', 'batch'].includes(route.name) ? 'on' : ''} href="#/data">
              <span aria-hidden="true">🗂</span>
              {t('data')}
              {dataBadge > 0 && <i className={pending ? 'tab-count tab-count--alert' : 'tab-count'}>{dataBadge}</i>}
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
