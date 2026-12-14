import { useCallback, useEffect, useMemo, useState } from 'react';
import { loadDataSet, mergeVenues, type DataSet } from './core/data';
import { localVenues, persistStorage, saveLocalVenue } from './core/store';
import type { Lang, ListedVenue, Venue } from './core/types';
import { initialLang, LANGS, LangContext, makeT } from './i18n';
import { go, useRoute } from './router';
import { useToast } from './ui/bits';
import { applyFilters, EMPTY_FILTERS, FilterBar, VenueList, type Filters } from './ui/Browse';
import { DataPage } from './ui/DataPage';
import { MapView } from './ui/MapView';
import { VenueDetail } from './ui/VenueDetail';
import { VenueForm } from './ui/VenueForm';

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
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [userPos, setUserPos] = useState<{ lat: number; lng: number }>();
  const [listOpen, setListOpen] = useState(false);
  const [toast, showToast] = useToast();

  const reload = useCallback(async (withData: boolean) => {
    if (withData) setData(await loadDataSet());
    try {
      setDrafts(await localVenues());
    } catch {
      setDrafts([]);
    }
  }, []);

  useEffect(() => {
    void reload(true);
    void persistStorage();
  }, [reload]);

  const venues = useMemo(() => (data ? mergeVenues(data, drafts) : []), [data, drafts]);
  const visible = useMemo(() => applyFilters(venues, filters), [venues, filters]);
  const selectedId = route.name === 'venue' ? route.id : undefined;
  const selected = venues.find((v) => v.id === selectedId);

  const locateMe = () =>
    navigator.geolocation?.getCurrentPosition(
      (p) => setUserPos({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => showToast(t('geoDenied')),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 },
    );

  const remove = async (v: ListedVenue) => {
    if (!confirm(v.source === 'osm' ? t('confirmHide') : t('confirmDelete'))) return;
    const { status: _s, haystack: _h, ...plain } = v;
    await saveLocalVenue({ ...plain, deleted: true, updatedAt: new Date().toISOString() });
    await reload(false);
    go('/');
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
      <a className="btn btn--ghost btn--small" href="#/data" title={t('data')}>
        🗂 <span className="hide-sm">{t('data')}</span>
        {drafts.length > 0 && <span className="count">{drafts.length}</span>}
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
    page = <DataPage drafts={drafts} published={data.published} osmCount={data.osm.length} onChanged={(d) => void reload(d)} />;
  else
    page = (
      <div className={`browse ${listOpen ? 'browse--list' : ''} ${selected ? 'browse--detail' : ''}`}>
        <aside className="side">
          {selected ? (
            <VenueDetail venue={selected} metro={data.metro} onClose={() => go('/')} onDelete={(v) => void remove(v)} toast={showToast} />
          ) : (
            <>
              <FilterBar filters={filters} setFilters={setFilters} />
              <VenueList
                venues={visible}
                userPos={userPos}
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
          <MapView venues={visible} selectedId={selectedId} userPos={userPos} onSelect={(id) => go(`/v/${encodeURIComponent(id)}`)} />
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
