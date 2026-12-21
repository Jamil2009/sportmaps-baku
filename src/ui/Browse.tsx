import { useMemo, useState } from 'react';
import { DISTRICT_BY_ID, DISTRICTS, KINDS, SPORT_BY_ID, SPORTS } from '../core/catalog';
import { displayName } from '../core/data';
import { distance } from '../core/geo';
import { matchesWords, queryWords } from '../core/search';
import type { DistrictId, ListedVenue, SportId, VenueKind } from '../core/types';
import { useLang } from '../i18n';
import { OpenBadge, Photo, SportIcon, SportLabel, StatusBadge, UiIcon, formatDistance } from './bits';
import { openStatus } from '../core/hours';
import { fitsPrice, priceSigns } from '../core/price';
import { isFavorite } from '../core/favorites';
import { TodayLine } from './SectionsView';
import { catalogLink } from '../router';
import { hasTrainingToday, isForKids } from '../core/schedule';

export interface Filters {
  q: string;
  sports: SportId[];
  district: DistrictId | '';
  kind: VenueKind | '';
  verified: boolean;
  /** 0 any · -1 free only · 1..3 up to that price level. */
  price: number;
  osm: boolean;
  today: boolean;
  kids: boolean;
  openNow: boolean;
  favorites: boolean;
  /** km around the chosen point; 0 = any. */
  radius: number;
}

export const EMPTY_FILTERS: Filters = { q: '', sports: [], district: '', kind: '', verified: false, price: 0, today: false, kids: false, openNow: false, favorites: false, osm: true, radius: 0 };

export function applyFilters(venues: ListedVenue[], f: Filters, near?: { lat: number; lng: number }): ListedVenue[] {
  const now = new Date();
  const words = queryWords(f.q);
  return venues.filter(
    (v) =>
      (!f.sports.length || v.sports.some((s) => f.sports.includes(s))) &&
      (!f.district || v.district === f.district) &&
      (!f.kind || v.kind === f.kind) &&
      (!f.verified || !!v.verifiedAt) &&
      fitsPrice(v, f.price) &&
      (!f.today || hasTrainingToday(v, now)) &&
      (!f.kids || isForKids(v)) &&
      (!f.openNow || openStatus(v.hours, now)?.open === true) &&
      (!f.favorites || isFavorite(v.id)) &&
      (f.osm || v.status !== 'osm' || !!v.verifiedAt) &&
      (!words.length || matchesWords(v.haystack, words)) &&
      (!f.radius || !near || distance(near.lat, near.lng, v.lat, v.lng) <= f.radius * 1000),
  );
}

const activeCount = (f: Filters) =>
  f.sports.length + Number(!!f.district) + Number(!!f.kind) + Number(f.verified) + Number(!!f.price) + Number(f.today) + Number(f.kids) + Number(f.openNow) + Number(f.favorites) + Number(!f.osm);

export function FilterBar({ filters, setFilters }: { filters: Filters; setFilters: (f: Filters) => void }) {
  const { t, lang } = useLang();
  const [open, setOpen] = useState(false);
  const n = activeCount(filters);
  const toggleSport = (id: SportId) =>
    setFilters({
      ...filters,
      sports: filters.sports.includes(id) ? filters.sports.filter((s) => s !== id) : [...filters.sports, id],
    });
  return (
    <div className="filters">
      <div className="search-row">
        <input
          type="search"
          className="search"
          placeholder={t('search')}
          aria-label={t('search')}
          value={filters.q}
          onChange={(e) => setFilters({ ...filters, q: e.target.value })}
        />
        <button className={`btn btn--ghost ${n ? 'btn--active' : ''}`} onClick={() => setOpen(!open)} aria-expanded={open}>
          <UiIcon name="filters" /> {t('filters')}
          {n ? ` · ${n}` : ''}
        </button>
      </div>
      <div className="chips chips--scroll" role="group" aria-label={t('sports')}>
        {SPORTS.map((s) => (
          <button
            key={s.id}
            className={`chip ${filters.sports.includes(s.id) ? 'chip--on' : ''}`}
            style={{ '--c': s.color } as React.CSSProperties}
            aria-pressed={filters.sports.includes(s.id)}
            onClick={() => toggleSport(s.id)}
          >
            <SportLabel id={s.id} />
          </button>
        ))}
      </div>
      {open && (
        <div className="filter-panel">
          <select
            value={filters.district}
            aria-label={t('district')}
            onChange={(e) => setFilters({ ...filters, district: e.target.value as DistrictId | '' })}
          >
            <option value="">{t('allDistricts')}</option>
            {DISTRICTS.map((d) => (
              <option key={d.id} value={d.id}>
                {d.names[lang]}
              </option>
            ))}
          </select>
          <select
            value={filters.kind}
            aria-label={t('kind')}
            onChange={(e) => setFilters({ ...filters, kind: e.target.value as VenueKind | '' })}
          >
            <option value="">{t('allKinds')}</option>
            {KINDS.map((k) => (
              <option key={k.id} value={k.id}>
                {k.names[lang]}
              </option>
            ))}
          </select>
          <label className="check">
            <input type="checkbox" checked={filters.verified} onChange={(e) => setFilters({ ...filters, verified: e.target.checked })} />
            <UiIcon name="done" size={16} /> {t('onlyVerified')}
          </label>
          <select
            value={filters.price}
            aria-label={t('priceLevel')}
            onChange={(e) => setFilters({ ...filters, price: Number(e.target.value) })}
          >
            <option value={0}>{t('anyPrice')}</option>
            <option value={-1}>{t('freeOnly')}</option>
            {([1, 2, 3] as const).map((l) => (
              <option key={l} value={l}>
                {t('upToLevel', { signs: priceSigns(l) })} ({t(`level${l}` as 'level1')})
              </option>
            ))}
          </select>
          <label className="check">
            <input type="checkbox" checked={filters.openNow} onChange={(e) => setFilters({ ...filters, openNow: e.target.checked })} />
            <UiIcon name="clock" size={16} /> {t('filterOpen')}
          </label>
          <label className="check">
            <input type="checkbox" checked={filters.favorites} onChange={(e) => setFilters({ ...filters, favorites: e.target.checked })} />
            <UiIcon name="starFilled" size={15} /> {t('favorites')}
          </label>
          <label className="check">
            <input type="checkbox" checked={filters.today} onChange={(e) => setFilters({ ...filters, today: e.target.checked })} />
            <UiIcon name="clock" size={16} /> {t('filterToday')}
          </label>
          <label className="check">
            <input type="checkbox" checked={filters.kids} onChange={(e) => setFilters({ ...filters, kids: e.target.checked })} />
            <UiIcon name="kid" size={16} /> {t('filterKids')}
          </label>
          <label className="check">
            <input type="checkbox" checked={filters.osm} onChange={(e) => setFilters({ ...filters, osm: e.target.checked })} />
            {t('showOsm')}
          </label>
          {n > 0 && (
            <button className="btn btn--link" onClick={() => setFilters({ ...EMPTY_FILTERS, q: filters.q, radius: filters.radius })}>
              {t('reset')}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

const PAGE = 60;

const COLLATOR = new Intl.Collator('az');

export function VenueList({
  venues,
  userPos,
  onSelect,
}: {
  venues: ListedVenue[];
  userPos?: { lat: number; lng: number } | undefined;
  onSelect: (id: string) => void;
}) {
  const { t, lang } = useLang();
  const [limit, setLimit] = useState(PAGE);
  const rows = useMemo(() => {
    const r = venues.map((v) => ({ v, d: userPos ? distance(userPos.lat, userPos.lng, v.lat, v.lng) : undefined }));
    // Checked places first, then the ones with photos, then other added places, then named
    // imported ones, then unnamed ones. Names sort without leading quotes ("Ağa" → Ağa).
    const rank = (v: ListedVenue) =>
      v.verifiedAt ? 0 : v.status !== 'osm' ? (v.photos.length ? 1 : 2) : v.name ? 3 : 4;
    const keys = new Map(venues.map((v) => [v.id, v.name.replace(/^[^\p{L}\p{N}]+/u, '')]));
    return r.sort((a, b) => {
      if (a.d !== undefined && b.d !== undefined) return a.d - b.d;
      return rank(a.v) - rank(b.v) || COLLATOR.compare(keys.get(a.v.id)!, keys.get(b.v.id)!);
    });
  }, [venues, userPos]);
  return (
    <div className="list">
      <div className="list-count">{t('venuesCount', { n: venues.length })}</div>
      {!venues.length && (
        <div className="empty">
          <div className="empty-icon">
            <UiIcon name="search" size={40} />
          </div>
          <p>{t('nothingFound')}</p>
        </div>
      )}
      {rows.slice(0, limit).map(({ v, d }) => (
        <button key={v.id} className="card" onClick={() => onSelect(v.id)}>
          {v.photos[0] ? (
            <Photo id={v.photos[0]} thumb alt="" className="card-photo" />
          ) : (
            <div className="card-photo card-photo--empty" style={{ '--c': SPORT_BY_ID[v.sports[0] ?? 'other'].color } as React.CSSProperties}>
              <SportIcon id={v.sports[0] ?? 'other'} size={32} />
            </div>
          )}
          <div className="card-body">
            <div className="card-title">
              <span>
                {isFavorite(v.id) && (
                  <span className="fav-star">
                    <UiIcon name="starFilled" size={14} />
                    <span className="sr-only">{t('favorited')}</span>{' '}
                  </span>
                )}
                {displayName(v, lang, t('unnamed'))}
              </span>
              {d !== undefined && <span className="card-dist">{formatDistance(d, t)}</span>}
            </div>
            <div className="card-meta">
              {v.sports
                .filter((s) => s !== 'other' || v.sports.length === 1)
                .slice(0, 3)
                .map((s) => SPORT_BY_ID[s].names[lang])
                .join(', ')}
              {v.district ? ` · ${DISTRICT_BY_ID[v.district].names[lang]}` : ''}
              {v.free ? ` · ${t('free')}` : v.priceLevel ? ` · ${priceSigns(v.priceLevel)}` : ''}
            </div>
            <TodayLine sections={v.sections} />
            <div className="card-badges">
              <OpenBadge hours={v.hours} />
              <StatusBadge v={v} quiet />
            </div>
          </div>
        </button>
      ))}
      {rows.length > limit && (
        <button className="btn btn--ghost btn--wide" onClick={() => setLimit(limit + PAGE)}>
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
