import { useEffect, useMemo, useRef, useState } from 'react';
import { DISTRICT_BY_ID, DISTRICTS, KINDS, SPORT_BY_ID, SPORTS } from '../core/catalog';
import { isFavorite, toggleFavorite } from '../core/favorites';
import { activeCount, EMPTY_FILTERS, type Filters } from '../core/filters';
import { distance, nearestMetro } from '../core/geo';
import { displayName, hasOwnName, metroName } from '../core/naming';
import { richness } from '../core/pinLayout';
import { priceSigns } from '../core/price';
import type { DistrictId, ListedVenue, MetroStation, SportId, VenueKind } from '../core/types';
import { useLang } from '../i18n';
import { catalogLink } from '../router';
import { formatDistance, onFoot, OpenBadge, Photo, SportIcon, SportLabel, StatusBadge, UiIcon } from './bits';
import { RADII, type Near } from './near';
import { TodayLine } from './SectionsView';

export type { Filters } from '../core/filters';

const sportsByCount = (venues: ListedVenue[]): SportId[] => {
  const c = new Map<SportId, number>();
  for (const v of venues) for (const s of v.sports) c.set(s, (c.get(s) ?? 0) + 1);
  return SPORTS.map((s) => s.id)
    .filter((s) => s !== 'other' && c.get(s))
    .sort((a, b) => c.get(b)! - c.get(a)!);
};

/** The row under the search box: where, open now, free, then sports with the most places first. */
export function QuickChips({
  venues,
  filters,
  setFilters,
  near,
  onLocate,
  onNear,
  onMore,
}: {
  venues: ListedVenue[];
  filters: Filters;
  setFilters: (f: Filters) => void;
  near: Near | undefined;
  onLocate: () => void;
  onNear: (n: Near | undefined) => void;
  onMore: () => void;
}) {
  const { t, lang } = useLang();
  const order = useMemo(() => sportsByCount(venues), [venues]);
  const n = activeCount(filters);
  const toggle = (id: SportId) =>
    setFilters({ ...filters, sports: filters.sports.includes(id) ? filters.sports.filter((s) => s !== id) : [...filters.sports, id] });
  const chip = (id: SportId) => (
    <button key={id} className={`chip ${filters.sports.includes(id) ? 'chip--on' : ''}`} aria-pressed={filters.sports.includes(id)} onClick={() => toggle(id)}>
      <SportLabel id={id} />
    </button>
  );
  // Chosen things come first, so they stay in sight in the scrolling row.
  return (
    <div className="quick" role="group" aria-label={t('filters')}>
      <button className={`chip chip--icon ${n ? 'chip--count' : ''}`} onClick={onMore} aria-label={n ? `${t('filters')} (${n})` : t('filters')}>
        <UiIcon name="filters" /> {n > 0 && <b>{n}</b>}
      </button>
      {near ? (
        <button className="chip chip--on" onClick={() => onNear(undefined)} title={t('clearNear')}>
          <UiIcon name="locate" /> <span className="chip-text">{near.label ?? t('myLocation')}</span> <UiIcon name="close" size={15} />
        </button>
      ) : (
        <button className="chip" onClick={onLocate}>
          <UiIcon name="locate" /> {t('nearMe')}
        </button>
      )}
      {filters.district && (
        <button className="chip chip--on" onClick={() => setFilters({ ...filters, district: '' })}>
          {DISTRICT_BY_ID[filters.district].names[lang]} <UiIcon name="close" size={15} />
        </button>
      )}
      {filters.sports.map(chip)}
      <button className={`chip ${filters.openNow ? 'chip--on' : ''}`} aria-pressed={filters.openNow} onClick={() => setFilters({ ...filters, openNow: !filters.openNow })}>
        {t('filterOpen')}
      </button>
      {order.filter((s) => !filters.sports.includes(s)).map(chip)}
    </div>
  );
}

function Toggle({ on, label, hint, onChange }: { on: boolean; label: string; hint?: string; onChange: (on: boolean) => void }) {
  return (
    <label className="toggle">
      <span>
        {label}
        {hint && <small>{hint}</small>}
      </span>
      <input type="checkbox" role="switch" checked={on} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

/** All filters, applied live; the button says how many places are left. */
export function FilterSheet({
  venues,
  filters,
  setFilters,
  near,
  left,
  onClose,
}: {
  venues: ListedVenue[];
  filters: Filters;
  setFilters: (f: Filters) => void;
  near: Near | undefined;
  left: number;
  onClose: () => void;
}) {
  const { t, lang } = useLang();
  const ref = useRef<HTMLDialogElement>(null);
  const order = useMemo(() => sportsByCount(venues), [venues]);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  const set = (p: Partial<Filters>) => setFilters({ ...filters, ...p });
  const Pick = <V extends string | number>({ label, value, options, onPick }: { label: string; value: V; options: [V, string][]; onPick: (v: V) => void }) => (
    <fieldset className={`pick ${options.some(([, x]) => x.length > 9) ? 'pick--long' : ''}`}>
      <legend>{label}</legend>
      <div className="segmented">
        {options.map(([v, text]) => (
          <button type="button" key={String(v)} className={v === value ? 'on' : ''} aria-pressed={v === value} onClick={() => onPick(v)}>
            {text}
          </button>
        ))}
      </div>
    </fieldset>
  );
  return (
    <dialog ref={ref} className="sheet" aria-label={t('filters')} onClose={onClose} onClick={(e) => e.target === ref.current && ref.current.close()}>
      <div className="sheet-body">
        <header className="sheet-head">
          <h2>{t('filters')}</h2>
          <button className="icon-btn" aria-label={t('close')} onClick={() => ref.current?.close()}>
            <UiIcon name="close" size={22} />
          </button>
        </header>
        <div className="sheet-scroll">
          {near && Pick({ label: t('radius'), value: filters.radius, options: [[0, t('any')], ...RADII.map((r): [number, string] => [r, `${r} ${t('km')}`])], onPick: (radius) => set({ radius }) })}
          <fieldset className="pick">
            <legend>{t('sports')}</legend>
            <div className="chips">
              {order.map((id) => {
                const on = filters.sports.includes(id);
                return (
                  <button type="button" key={id} className={`chip ${on ? 'chip--on' : ''}`} aria-pressed={on} onClick={() => set({ sports: on ? filters.sports.filter((s) => s !== id) : [...filters.sports, id] })}>
                    <SportLabel id={id} />
                  </button>
                );
              })}
            </div>
          </fieldset>
          <label className="pick">
            <span className="pick-label">{t('district')}</span>
            <select value={filters.district} onChange={(e) => set({ district: e.target.value as DistrictId | '' })}>
              <option value="">{t('allDistricts')}</option>
              {DISTRICTS.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.names[lang]}
                </option>
              ))}
            </select>
          </label>
          {Pick<VenueKind | ''>({ label: t('kind'), value: filters.kind, options: [['', t('any')], ...KINDS.map((k): [VenueKind, string] => [k.id, k.names[lang]])], onPick: (kind) => set({ kind }) })}
          {Pick({ label: t('price'), value: filters.price, options: [[0, t('any')], [-1, t('free')], [1, priceSigns(1)], [2, `≤ ${priceSigns(2)}`]], onPick: (price) => set({ price }) })}
          <div className="toggles">
            <Toggle on={filters.openNow} label={t('filterOpen')} onChange={(openNow) => set({ openNow })} />
            <Toggle on={filters.today} label={t('filterToday')} onChange={(today) => set({ today })} />
            <Toggle on={filters.kids} label={t('filterKids')} onChange={(kids) => set({ kids })} />
            <Toggle on={filters.verified} label={t('onlyVerified')} onChange={(verified) => set({ verified })} />
            <Toggle on={filters.named} label={t('namedOnly')} hint={t('namedOnlyHint')} onChange={(named) => set({ named })} />
          </div>
        </div>
        <footer className="sheet-foot">
          <button className="btn btn--ghost" disabled={!activeCount(filters)} onClick={() => setFilters({ ...EMPTY_FILTERS, q: filters.q })}>
            {t('reset')}
          </button>
          <button className="btn btn--primary" onClick={() => ref.current?.close()}>
            {t('showPlaces', { n: left })}
          </button>
        </footer>
      </div>
    </dialog>
  );
}

const PAGE = 40;
const COLLATOR = new Intl.Collator('az');

export function VenueRow({ v, d, metro, onSelect }: { v: ListedVenue; d?: number | undefined; metro?: MetroStation[] | undefined; onSelect: (id: string) => void }) {
  const { t, lang } = useLang();
  const [fav, setFav] = useState(() => isFavorite(v.id));
  const own = hasOwnName(v);
  const real = v.sports.filter((s) => s !== 'other');
  // Unnamed public courts repeat their type ("Football pitch"); a settlement, landmark or the
  // nearest metro sets them apart, so the list reads as if it was always meant that way.
  const stop = !own && metro ? nearestMetro(v.lat, v.lng, metro, 900) : undefined;
  const locator = own ? undefined : v.settlement || v.landmark || (stop ? t('metroStop', { name: metroName(stop.station, lang) }) : undefined);
  const meta = [
    // An unnamed place already says its sport in the title.
    (own || real.length > 1) && real.slice(0, 3).map((s) => SPORT_BY_ID[s].names[lang]).join(', '),
    v.district && DISTRICT_BY_ID[v.district].names[lang],
    locator,
    v.free ? t('free') : v.priceLevel && priceSigns(v.priceLevel),
  ].filter(Boolean);
  return (
    <li className="row">
      <button className="row-main" onClick={() => onSelect(v.id)}>
        {v.photos[0] ? <Photo id={v.photos[0]} thumb alt="" className="tile" /> : <SportIcon id={v.sports[0] ?? 'other'} size={32} className="tile" />}
        <span className="row-body">
          <span className="row-title">{displayName(v, lang)}</span>
          <span className="row-meta">{meta.join(' · ')}</span>
          <TodayLine sections={v.sections} />
          <span className="row-badges">
            <OpenBadge hours={v.hours} />
            <StatusBadge v={v} quiet />
          </span>
        </span>
        {d !== undefined && (
          <span className="row-dist">
            <b>{formatDistance(d, t)}</b>
            {onFoot(d) && <small>{t('onFoot', { n: onFoot(d)! })}</small>}
          </span>
        )}
      </button>
      <button className={`icon-btn heart ${fav ? 'on' : ''}`} aria-pressed={fav} aria-label={fav ? t('favorited') : t('favorite')} onClick={() => setFav(toggleFavorite(v.id))}>
        <UiIcon name={fav ? 'heartFilled' : 'heart'} size={20} />
      </button>
    </li>
  );
}

export function VenueList({
  venues,
  userPos,
  metro,
  filtered = false,
  onSelect,
  onLocate,
  onReset,
}: {
  venues: ListedVenue[];
  userPos?: { lat: number; lng: number } | undefined;
  metro?: MetroStation[] | undefined;
  filtered?: boolean;
  onSelect: (id: string) => void;
  onLocate?: () => void;
  onReset?: () => void;
}) {
  const { t, lang } = useLang();
  const [limit, setLimit] = useState(PAGE);
  useEffect(() => setLimit(PAGE), [venues]);
  const rows = useMemo(() => {
    const r = venues.map((v) => ({ v, d: userPos ? distance(userPos.lat, userPos.lng, v.lat, v.lng) : undefined, rich: richness(v), key: v.name.replace(/^[^\p{L}\p{N}]+/u, '') }));
    // Nearest first when we know where the user is; otherwise the places we know most about.
    return r.sort((a, b) => (a.d !== undefined && b.d !== undefined ? a.d - b.d : b.rich - a.rich || COLLATOR.compare(a.key, b.key)));
  }, [venues, userPos]);
  return (
    <div className="list">
      <div className="list-head">
        <b>{venues.length === 1 && lang === 'en' ? '1 place' : t('venuesCount', { n: venues.length })}</b>
        {userPos ? (
          <span>{t('nearestFirst')}</span>
        ) : (
          onLocate && (
            <button className="btn btn--link" onClick={onLocate}>
              <UiIcon name="locate" size={16} /> {t('showNearest')}
            </button>
          )
        )}
      </div>
      {!venues.length && (
        <div className="empty">
          <UiIcon name="search" size={36} />
          <p>{t('nothingFound')}</p>
          {filtered && onReset && (
            <button className="btn btn--primary" onClick={onReset}>
              {t('reset')}
            </button>
          )}
        </div>
      )}
      <ul className="rows">
        {rows.slice(0, limit).map(({ v, d }) => (
          <VenueRow key={v.id} v={v} d={d} metro={metro} onSelect={onSelect} />
        ))}
      </ul>
      {rows.length > limit && (
        <button className="btn btn--wide" onClick={() => setLimit(limit + PAGE)}>
          {t('showMore')}
        </button>
      )}
      {/* Plain pages by sport and district: also how search engines find every place. */}
      {import.meta.env.PROD && (
        <a className="catalog-link" href={catalogLink(lang)}>
          <UiIcon name="catalog" size={16} /> {t('catalog')}
        </a>
      )}
    </div>
  );
}
