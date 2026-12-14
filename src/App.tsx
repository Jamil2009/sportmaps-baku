import { useCallback, useEffect, useMemo, useState } from 'react';
import { loadDataSet, mergeCoaches, mergeVenues, type DataSet } from './core/data';
import { localCoaches, localVenues, persistStorage, saveLocalCoach, saveLocalVenue } from './core/store';
import type { Coach, Lang, ListedCoach, ListedVenue, Venue } from './core/types';
import { initialLang, LANGS, LangContext, makeT } from './i18n';
import { go, useRoute } from './router';
import { useToast } from './ui/bits';
import { applyFilters, EMPTY_FILTERS, FilterBar, VenueList, type Filters } from './ui/Browse';
import { CoachForm, CoachList, CoachPage } from './ui/Coaches';
import { DataPage } from './ui/DataPage';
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
      setDrafts(await localVenues());
      setCoachDrafts(await localCoaches());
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
  const visible = useMemo(() => applyFilters(venues, filters, near), [venues, filters, near]);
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

  const remove = async (v: ListedVenue) => {
    if (!confirm(v.source === 'osm' ? t('confirmHide') : t('confirmDelete'))) return;
    const { status: _s, haystack: _h, ...plain } = v;
    await saveLocalVenue({ ...plain, deleted: true, updatedAt: new Date().toISOString() });
    await reload(false);
    go('/');
  };

  const removeCoach = async (c: ListedCoach) => {
    if (!confirm(t('confirmDeleteCoach'))) return;
    const { status: _s, haystack: _h, ...plain } = c;
    await saveLocalCoach({ ...plain, deleted: true, updatedAt: new Date().toISOString() });
    await reload(false);
    go('/coaches');
  };

  const share = async (url: string) => {
    if (navigator.share) {
      try {
        await navigator.share({ url });
        return;
      } catch {
        // cancelled: copy instead
      }
    }
    await navigator.clipboard?.writeText(url);
    showToast(t('linkCopied'));
  };

  const ctx = useMemo(() => ({ lang, t, setLang }), [lang, t]);

  const header = (
    <header className="topbar">
      <a className="brand" href="#/">
        <img src="./icon.svg" alt="" width={28} height={28} />
        <span>
          <b>SportMaps</b> Baku
        </span>
      </a>
      <div className="spacer" />
      <a className="btn btn--ghost btn--small" href="#/coaches" title={t('coaches')}>
        👤 <span className="hide-sm">{t('coaches')}</span>
      </a>
      <a className="btn btn--ghost btn--small" href="#/data" title={t('data')}>
        🗂 <span className="hide-sm">{t('data')}</span>
        {draftCount > 0 && <span className="count">{draftCount}</span>}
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
  if (!data) page = <p className="loading">{t('loading')}</p>;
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
          onCancel={() => history.back()}
          onSaved={(id) => {
            void reload(false).then(() => {
              showToast(t('saved'));
              go(`/v/${encodeURIComponent(id)}`);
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
        onChanged={(d) => void reload(d)}
      />
    );
  else if (route.name === 'coaches') page = <CoachList coaches={coaches} venues={venues} />;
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
            go(`/coach/${encodeURIComponent(id)}`);
          })
        }
      />
    );
  }
  else
    page = (
      <div className={`browse ${listOpen ? 'browse--list' : ''} ${selected ? 'browse--detail' : ''}`}>
        <aside className="side">
          {selected ? (
            <VenueDetail venue={selected} metro={data.metro} coaches={coaches} onClose={() => go('/')} onDelete={(v) => void remove(v)} toast={showToast} />
          ) : (
            <>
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
                onSelect={(id) => {
                  setListOpen(false);
                  go(`/v/${encodeURIComponent(id)}`);
                }}
              />
              <button className="fab fab--small map-toggle" onClick={() => setListOpen(false)}>
                🗺 {t("map")}
              </button>
            </>
          )}
        </aside>
        <main className="map-area">
          <MapView venues={visible} selectedId={selectedId} userPos={near} radiusKm={filters.radius} onSelect={(id) => go(`/v/${encodeURIComponent(id)}`)} />
          <div className="fabs">
            <button className="fab fab--small" onClick={locateMe} title={t('nearMe')} aria-label={t('nearMe')}>
              ◎
            </button>
            <button className="fab fab--small show-sm" onClick={() => setListOpen(!listOpen)}>
              {listOpen ? `🗺 ${t('map')}` : `☰ ${t('list')}`}
            </button>
            <button className="fab" onClick={() => go('/add')}>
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
        {toast && (
          <div className="toast" role="status">
            {toast}
          </div>
        )}
      </div>
    </LangContext.Provider>
  );
}
