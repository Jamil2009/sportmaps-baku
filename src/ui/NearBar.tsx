import { useState } from 'react';
import { searchAddress, type Place } from '../core/nominatim';
import { fold } from '../core/search';
import type { MetroStation } from '../core/types';
import { UiIcon } from './bits';
import { useLang } from '../i18n';

/** Where the user is: from GPS (no label) or from an address / metro they picked. */
export interface Near {
  lat: number;
  lng: number;
  label?: string;
}

export const RADII = [1, 3, 5, 10];

interface Props {
  near: Near | undefined;
  radius: number;
  metro: MetroStation[];
  onNear: (n: Near | undefined) => void;
  onRadius: (km: number) => void;
  onError: (msg: string) => void;
}

export function locate(onNear: (n: Near) => void, onError: () => void, onDone?: () => void) {
  if (!navigator.geolocation) {
    onError();
    onDone?.();
    return;
  }
  navigator.geolocation.getCurrentPosition(
    (p) => {
      onNear({ lat: p.coords.latitude, lng: p.coords.longitude });
      onDone?.();
    },
    () => {
      onError();
      onDone?.();
    },
    { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
  );
}

export function NearBar({ near, radius, metro, onNear, onRadius, onError }: Props) {
  const { t, lang } = useLang();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Place[]>();
  const [busy, setBusy] = useState<'gps' | 'search'>();

  const metroName = (s: MetroStation) => (lang === 'ru' ? s.ru : lang === 'az' ? undefined : s.en) ?? s.name;

  const search = async () => {
    const q = query.trim();
    if (!q) return;
    setBusy('search');
    // Metro stations are matched on the device first: "Гянджлик", "28 May", "Nizami".
    const f = fold(q.replace(/^(м\.|m\.|metro|метро|地铁)\s*/i, ''));
    const stations: Place[] = metro
      .filter((s) => [s.name, s.ru, s.en].some((n) => n && fold(n).includes(f)))
      .slice(0, 3)
      .map((s) => ({ lat: s.lat, lng: s.lng, label: t('metroShort', { name: metroName(s) }) }));
    let found: Place[] = [];
    try {
      found = navigator.onLine ? await searchAddress(q, lang === 'zh' ? 'en' : lang) : [];
    } catch {
      // offline or blocked: metro results only
    }
    const all = [...stations, ...found];
    setResults(all);
    setBusy(undefined);
    if (!all.length) onError(t('noAddress'));
  };

  if (near)
    return (
      <div className="near near--set">
        <span className="near-label" title={near.label}>
          <UiIcon name="pin" size={16} /> {near.label ?? t('myLocation')}
        </span>
        <select value={radius} aria-label={t('radius')} onChange={(e) => onRadius(Number(e.target.value))}>
          <option value={0}>{t('anyRadius')}</option>
          {RADII.map((r) => (
            <option key={r} value={r}>
              ≤ {r} {t('km')}
            </option>
          ))}
        </select>
        <button className="btn btn--ghost btn--small" aria-label={t('clearNear')} title={t('clearNear')} onClick={() => onNear(undefined)}>
          <UiIcon name="close" />
        </button>
      </div>
    );

  return (
    <div className="near">
      <button
        className="btn btn--primary near-btn"
        disabled={busy === 'gps'}
        aria-label={t('findNear')}
        onClick={() => {
          setBusy('gps');
          locate(onNear, () => onError(t('geoDenied')), () => setBusy(undefined));
        }}
      >
        <UiIcon name="pin" size={20} />
        <span className="near-btn-text">{busy === 'gps' ? t('locating') : t('findNear')}</span>
      </button>
      <form
        className="near-form"
        onSubmit={(e) => {
          e.preventDefault();
          void search();
        }}
      >
        <input
          type="search"
          value={query}
          placeholder={t('orAddress')}
          aria-label={t('orAddress')}
          onChange={(e) => {
            setQuery(e.target.value);
            setResults(undefined);
          }}
        />
        <button className="btn" type="submit" disabled={!query.trim() || busy === 'search'} aria-label={t('find')}>
          {busy === 'search' ? '…' : <UiIcon name="search" />}
        </button>
      </form>
      {results && results.length > 0 && (
        <ul className="near-results">
          {results.map((p, i) => (
            <li key={i}>
              <button
                onClick={() => {
                  onNear(p);
                  setResults(undefined);
                  setQuery('');
                }}
              >
                {p.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
