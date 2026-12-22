import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { DISTRICTS, DISTRICT_BY_ID, SPORT_BY_ID, SPORTS } from '../core/catalog';
import { distance } from '../core/geo';
import { displayName, hasOwnName } from '../core/naming';
import { searchAddress, type Place } from '../core/nominatim';
import { fold, matchesWords, queryWords } from '../core/search';
import type { ListedVenue, MetroStation, SportId } from '../core/types';
import { useLang } from '../i18n';
import { formatDistance, SportIcon, UiIcon } from './bits';
import type { Filters } from './Browse';
import type { Near } from './near';
import type { UiIconName } from './uiIcons';

interface Option {
  id: string;
  group: string;
  icon: UiIconName | { sport: SportId };
  title: string;
  sub?: string;
  run: () => void;
  /** Keep the panel open: this only fetches more suggestions. */
  stay?: boolean;
}

interface Props {
  venues: ListedVenue[];
  metro: MetroStation[];
  near: Near | undefined;
  filters: Filters;
  setFilters: (f: Filters) => void;
  onNear: (n: Near) => void;
  onLocate: () => void;
  onOpen: (id: string) => void;
}

/**
 * The one search box: a sport, a district, a metro station, a place or an address. Everything but
 * the address is found on the device while typing; addresses are looked up only when asked.
 */
export function SearchBox({ venues, metro, near, filters, setFilters, onNear, onLocate, onOpen }: Props) {
  const { t, lang } = useLang();
  const [q, setQ] = useState(filters.q);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [found, setFound] = useState<Place[]>();
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();

  useEffect(() => setQ(filters.q), [filters.q]);
  // Leaving without choosing: the box says again what the map is showing.
  const cancel = () => {
    setQ(filters.q);
    setFound(undefined);
    setOpen(false);
    input.current?.blur();
  };
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && cancel();
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open, filters.q]); // eslint-disable-line

  const counts = useMemo(() => {
    const c = new Map<SportId, number>();
    for (const v of venues) for (const s of v.sports) c.set(s, (c.get(s) ?? 0) + 1);
    return c;
  }, [venues]);
  const count = (n: number) => (n === 1 && lang === 'en' ? '1 place' : t('venuesCount', { n }));
  const metroName = (s: MetroStation) => (lang === 'ru' ? s.ru : lang === 'az' ? undefined : s.en) ?? s.name;

  const lookUp = async () => {
    setBusy(true);
    try {
      setFound(navigator.onLine ? await searchAddress(q.trim(), lang === 'zh' ? 'en' : lang) : []);
    } catch {
      setFound([]);
    } finally {
      setBusy(false);
    }
  };

  const options = useMemo<Option[]>(() => {
    const sport = (s: SportId): Option => ({
      id: `s-${s}`,
      group: t('sSports'),
      icon: { sport: s },
      title: SPORT_BY_ID[s].names[lang],
      sub: count(counts.get(s) ?? 0),
      run: () => setFilters({ ...filters, q: '', sports: [s] }),
    });
    const text = q.trim();
    const around: Option = { id: 'near', group: '', icon: 'locate', title: t('findNear'), run: onLocate };
    if (!text)
      return [
        around,
        ...SPORTS.filter((s) => s.id !== 'other' && counts.get(s.id))
          .sort((a, b) => counts.get(b.id)! - counts.get(a.id)!)
          .slice(0, 8)
          .map((s) => sport(s.id)),
      ];
    const f = fold(text.replace(/^(м\.|m\.|metro|метро|地铁)\s*/i, ''));
    const says = (names: (string | undefined)[]) => !!f && names.some((n) => n && fold(n).split(' ').some((_w, i, all) => all.slice(i).join(' ').startsWith(f)));
    const words = queryWords(text);
    const hits = venues.filter((v) => matchesWords(v.haystack, words));
    // A word of the name beginning with the text beats a match somewhere inside.
    const starts = (v: ListedVenue) => (fold(v.name).startsWith(f) ? 2 : ` ${fold(v.name)}`.includes(` ${f}`) ? 1 : 0);
    const far = (v: ListedVenue) => (near ? distance(near.lat, near.lng, v.lat, v.lng) : 0);
    return [
      ...SPORTS.filter((s) => s.id !== 'other' && says(Object.values(s.names))).slice(0, 3).map((s) => sport(s.id)),
      ...metro.filter((s) => says([s.name, s.ru, s.en])).slice(0, 3).map((s): Option => ({
        id: `m-${s.name}`,
        group: t('sMetro'),
        icon: 'metro',
        title: metroName(s),
        sub: t('sAroundIt'),
        run: () => onNear({ lat: s.lat, lng: s.lng, label: t('metroShort', { name: metroName(s) }) }),
      })),
      ...DISTRICTS.filter((d) => says(Object.values(d.names))).slice(0, 2).map((d): Option => ({
        id: `d-${d.id}`,
        group: t('sDistricts'),
        icon: 'map',
        title: d.names[lang],
        sub: count(venues.filter((v) => v.district === d.id).length),
        run: () => setFilters({ ...filters, q: '', district: d.id }),
      })),
      ...hits
        .filter(hasOwnName)
        .sort((a, b) => starts(b) - starts(a) || far(a) - far(b))
        .slice(0, 6)
        .map((v): Option => ({
          id: `v-${v.id}`,
          group: t('sPlaces'),
          icon: { sport: v.sports[0] ?? 'other' },
          title: displayName(v, lang),
          sub: [v.district && DISTRICT_BY_ID[v.district].names[lang], near && formatDistance(far(v), t)].filter(Boolean).join(' · '),
          run: () => onOpen(v.id),
        })),
      ...(hits.length > 1
        ? [{ id: 'all', group: t('sPlaces'), icon: 'search', title: t('sResults', { q: text }), sub: count(hits.length), run: () => setFilters({ ...filters, q: text }) } satisfies Option]
        : []),
      ...(found
        ? found.map((p, i): Option => ({ id: `a-${i}`, group: t('sAddress'), icon: 'pin', title: p.label ?? text, sub: t('sAroundIt'), run: () => onNear(p) }))
        : text.length > 2
          ? [{ id: 'address', group: t('sAddress'), icon: 'pin', title: busy ? t('locating') : t('sFindAddress', { q: text }), run: () => void lookUp(), stay: true } satisfies Option]
          : []),
    ];
  }, [q, venues, metro, near, filters, found, busy, lang, t]); // eslint-disable-line

  const choose = (o: Option) => {
    o.run();
    if (o.stay) return;
    setQ(o.id === 'all' ? q.trim() : '');
    setOpen(false);
    setFound(undefined);
    input.current?.blur();
  };

  return (
    <div className={`searchbox ${open ? 'searchbox--open' : ''}`} ref={box}>
      <div className="searchbox-field">
        <UiIcon name="search" size={20} />
        <input
          ref={input}
          type="text"
          inputMode="search"
          enterKeyHint="search"
          autoComplete="off"
          autoCorrect="off"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={active >= 0 && options[active] ? `${listId}-${options[active]!.id}` : undefined}
          aria-label={t('searchAll')}
          placeholder={t('searchAll')}
          value={q}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQ(e.target.value);
            setFound(undefined);
            setActive(-1);
            setOpen(true);
            if (!e.target.value && filters.q) setFilters({ ...filters, q: '' });
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault();
              setOpen(true);
              setActive((i) => (i + (e.key === 'ArrowDown' ? 1 : options.length)) % Math.max(options.length, 1));
            } else if (e.key === 'Enter') {
              e.preventDefault();
              const o = options[active] ?? (q.trim() ? options.find((x) => x.id === 'all') ?? options[0] : undefined);
              if (o) choose(o);
            } else if (e.key === 'Escape') {
              cancel();
            }
          }}
        />
        {(q || open) && (
          <button
            type="button"
            className="icon-btn"
            aria-label={t('clear')}
            onClick={() => {
              if (filters.q) setFilters({ ...filters, q: '' });
              setQ('');
              setFound(undefined);
              setOpen(false);
            }}
          >
            <UiIcon name="close" size={20} />
          </button>
        )}
      </div>
      {open && (
        <ul className="searchbox-panel" id={listId} role="listbox" aria-label={t('searchAll')}>
          {options.map((o, i) => (
            <li key={o.id} role="presentation">
              {o.group && o.group !== options[i - 1]?.group && <div className="searchbox-group">{o.group}</div>}
              <button
                type="button"
                role="option"
                id={`${listId}-${o.id}`}
                aria-selected={i === active}
                tabIndex={-1}
                className={i === active ? 'on' : ''}
                onClick={() => choose(o)}
              >
                {typeof o.icon === 'string' ? <UiIcon name={o.icon} size={20} /> : <SportIcon id={o.icon.sport} size={24} />}
                <span>{o.title}</span>
                {o.sub && <small>{o.sub}</small>}
              </button>
            </li>
          ))}
          {found?.length === 0 && <li className="searchbox-none">{t('noAddress')}</li>}
        </ul>
      )}
    </div>
  );
}
