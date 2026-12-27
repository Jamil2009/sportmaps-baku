import { useEffect, useMemo, useRef, useState } from 'react';
import { DISTRICT_BY_ID, SPORT_BY_ID } from '../core/catalog';
import { isFavorite, toggleFavorite } from '../core/favorites';
import { distance, nearestMetro } from '../core/geo';
import { displayName, hasOwnName, metroName } from '../core/naming';
import type { ListedVenue, MetroStation } from '../core/types';
import { useLang } from '../i18n';
import { formatDistance, OpenBadge, Photo, SportIcon, UiIcon } from './bits';
import type { Near } from './near';

const HOW_MANY = 12;

function PlaceCard({ v, near, metro, on, onOpen }: { v: ListedVenue; near: Near | undefined; metro?: MetroStation[] | undefined; on: boolean; onOpen: () => void }) {
  const { t, lang } = useLang();
  const [fav, setFav] = useState(() => isFavorite(v.id));
  const real = v.sports.filter((s) => s !== 'other');
  const own = hasOwnName(v);
  // Tell apart the many unnamed courts by a settlement, landmark or the nearest metro.
  const stop = !own && metro ? nearestMetro(v.lat, v.lng, metro, 900) : undefined;
  const locator = own ? undefined : v.settlement || v.landmark || (stop ? t('metroStop', { name: metroName(stop.station, lang) }) : undefined);
  const meta = [
    near && formatDistance(distance(near.lat, near.lng, v.lat, v.lng), t),
    (own || real.length > 1) && real.slice(0, 2).map((s) => SPORT_BY_ID[s].names[lang]).join(', '),
    v.district && DISTRICT_BY_ID[v.district].names[lang],
    locator,
  ].filter(Boolean);
  return (
    // The cards beside the chosen one are for a finger's swipe; the keyboard has the list for that.
    <li className="place-card" inert={!on}>
      <button className="place-card-main" onClick={onOpen}>
        {v.photos[0] ? <Photo id={v.photos[0]} thumb alt="" className="tile" /> : <SportIcon id={v.sports[0] ?? 'other'} size={36} className="tile" />}
        <span className="row-body">
          <span className="row-title">{displayName(v, lang)}</span>
          <span className="row-meta">{meta.join(' · ')}</span>
          <OpenBadge hours={v.hours} />
        </span>
      </button>
      <button className={`icon-btn place-card-heart ${fav ? 'on' : ''}`} aria-pressed={fav} aria-label={fav ? t('favorited') : t('favorite')} onClick={() => setFav(toggleFavorite(v.id))}>
        <UiIcon name={fav ? 'heartFilled' : 'heart'} size={21} />
      </button>
      <div className="place-card-actions">
        <a className="btn btn--primary" href={`https://www.google.com/maps/dir/?api=1&destination=${v.lat},${v.lng}`} target="_blank" rel="noopener noreferrer">
          <UiIcon name="route" /> {t('route')}
        </a>
        {v.phone && (
          <a className="btn btn--soft" href={`tel:${v.phone}`} aria-label={t('call')}>
            <UiIcon name="phone" />
          </a>
        )}
        <button className="btn btn--soft" onClick={onOpen}>
          {t('more')}
        </button>
      </div>
    </li>
  );
}

/**
 * On a phone a tap on the map shows the place as a card, with the map still in view. The places
 * around it are the next cards: swiping goes through them and the map follows.
 */
export function PlaceCards({
  venues,
  id,
  near,
  metro,
  onChange,
  onOpen,
}: {
  venues: ListedVenue[];
  id: string;
  near: Near | undefined;
  metro?: MetroStation[] | undefined;
  onChange: (id: string) => void;
  onOpen: (id: string) => void;
}) {
  const { t } = useLang();
  const box = useRef<HTMLUListElement>(null);
  // The place the row of cards starts from; a tap on a place outside the row starts a new one.
  const [start, setStart] = useState(id);
  const cards = useMemo(() => {
    const first = venues.find((v) => v.id === start);
    if (!first) return [];
    return venues
      .map((v) => ({ v, d: v === first ? -1 : distance(first.lat, first.lng, v.lat, v.lng) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, HOW_MANY)
      .map(({ v }) => v);
  }, [venues, start]);
  const idRef = useRef(id);
  idRef.current = id;

  const step = () => {
    const [a, b] = box.current?.children ?? [];
    return a && b ? (b as HTMLElement).offsetLeft - (a as HTMLElement).offsetLeft : 0;
  };
  const swiped = useRef<string | undefined>(undefined);
  useEffect(() => {
    // The card moved first and the map follows: nothing to scroll.
    if (swiped.current === id) return;
    swiped.current = undefined;
    const i = cards.findIndex((v) => v.id === id);
    if (i < 0) setStart(id);
    else box.current?.scrollTo({ left: i * step(), behavior: 'instant' });
  }, [id, cards]);

  // Choose the card the swipe came to rest on ("scrollend" is too new for many iPhones).
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  const onScroll = () => {
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      const w = step();
      if (!w || !box.current) return;
      const v = cards[Math.round(box.current.scrollLeft / w)];
      if (!v || v.id === idRef.current) return;
      swiped.current = v.id;
      onChange(v.id);
    }, 110);
  };

  // The cards at the sides are inert, so a tap on their visible edge lands on the row itself.
  const onEdge = (e: React.MouseEvent<HTMLUListElement>) => {
    if (e.target !== e.currentTarget) return;
    const x = e.clientX - e.currentTarget.getBoundingClientRect().left;
    const way = x > e.currentTarget.clientWidth - 34 ? 1 : x < 34 ? -1 : 0;
    if (way) e.currentTarget.scrollBy({ left: way * step(), behavior: 'smooth' });
  };

  return (
    <ul className="place-cards" ref={box} onScroll={onScroll} onClick={onEdge} aria-label={t('onMap')}>
      {cards.map((v) => (
        <PlaceCard key={v.id} v={v} near={near} metro={metro} on={v.id === id} onOpen={() => onOpen(v.id)} />
      ))}
    </ul>
  );
}
