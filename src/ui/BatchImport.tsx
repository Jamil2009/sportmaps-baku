import { useRef, useState } from 'react';
import { SPORTS } from '../core/catalog';
import { displayName } from '../core/naming';
import { localDate, today } from '../core/data';
import { distance, findDistrict } from '../core/geo';
import { reverseGeocode } from '../core/nominatim';
import { addPhoto, newId } from '../core/photos';
import { removePhoto, saveLocalVenue } from '../core/store';
import type { DistrictShape, ListedVenue, SportId, Venue } from '../core/types';
import { useLang } from '../i18n';
import { goBack } from '../router';
import { formatDistance, Photo, SportLabel, UiIcon } from './bits';

/**
 * "Walk with the camera": take photos of places with the phone's own camera (location on), then
 * load them all here. Photos taken at the same spot become one place, with the point, street and
 * district filled in; you only pick the sport. Photos near a place already on the map can be added
 * to it instead.
 */

interface Group {
  key: string;
  lat: number;
  lng: number;
  photos: string[];
  takenAt?: string;
  address?: string;
  settlement?: string;
  sports: SportId[];
  name: string;
  /** A venue already on the map within 70 m. */
  near?: { v: ListedVenue; d: number };
  action: 'new' | 'attach' | 'skip';
  saved?: boolean;
}

const SAME_PLACE = 60; // metres

interface Props {
  venues: ListedVenue[];
  districts: DistrictShape[];
  onDone: () => void;
}

export function BatchImport({ venues, districts, onDone }: Props) {
  const { t, lang } = useLang();
  const [groups, setGroups] = useState<Group[]>([]);
  const [noGps, setNoGps] = useState<string[]>([]);
  const [progress, setProgress] = useState<{ done: number; total: number }>();
  const [saved, setSaved] = useState<number>();
  const input = useRef<HTMLInputElement>(null);

  const update = (key: string, patch: Partial<Group>) =>
    setGroups((gs) => gs.map((g) => (g.key === key ? { ...g, ...patch } : g)));

  const load = async (files: FileList | null) => {
    if (!files?.length) return;
    const list = Array.from(files);
    setProgress({ done: 0, total: list.length });
    const found: Group[] = [...groups];
    const lost: string[] = [];
    // Oldest first, so a walk is processed in the order it was taken.
    const items: { id: string; gps?: { lat: number; lng: number }; takenAt?: string }[] = [];
    for (const [i, f] of list.entries()) {
      try {
        items.push(await addPhoto(f));
      } catch {
        // unreadable file: skip
      }
      setProgress({ done: i + 1, total: list.length });
    }
    items.sort((a, b) => (a.takenAt ?? '').localeCompare(b.takenAt ?? ''));
    for (const p of items) {
      if (!p.gps) {
        lost.push(p.id);
        continue;
      }
      const g = found.find((x) => distance(x.lat, x.lng, p.gps!.lat, p.gps!.lng) < SAME_PLACE);
      if (g) {
        g.photos.push(p.id);
        // Keep the point at the average of the photos.
        const n = g.photos.length;
        g.lat += (p.gps.lat - g.lat) / n;
        g.lng += (p.gps.lng - g.lng) / n;
      } else {
        found.push({
          key: newId('g_'),
          lat: p.gps.lat,
          lng: p.gps.lng,
          photos: [p.id],
          ...(p.takenAt ? { takenAt: p.takenAt } : {}),
          sports: [],
          name: '',
          action: 'new',
        });
      }
    }
    for (const g of found) {
      const near = venues
        .map((v) => ({ v, d: distance(g.lat, g.lng, v.lat, v.lng) }))
        .filter((x) => x.d < 70)
        .sort((a, b) => a.d - b.d)[0];
      if (near && !g.near) {
        g.near = near;
        g.action = 'attach';
      }
    }
    setGroups(found);
    setNoGps((x) => [...x, ...lost]);
    setProgress(undefined);
    // Street names, one request per place (Nominatim allows one per second).
    if (navigator.onLine)
      for (const g of found.filter((x) => !x.address)) {
        try {
          const r = await reverseGeocode(g.lat, g.lng);
          update(g.key, { ...(r.address ? { address: r.address } : {}), ...(r.settlement ? { settlement: r.settlement } : {}) });
        } catch {
          // offline: the address can be added later
        }
      }
  };

  const saveAll = async () => {
    let n = 0;
    const now = new Date().toISOString();
    for (const g of groups) {
      if (g.saved) continue;
      if (g.action === 'skip') {
        for (const id of g.photos) await removePhoto(id);
        update(g.key, { saved: true });
        continue;
      }
      const checkedOn = g.takenAt ? localDate(new Date(g.takenAt)) : today();
      if (g.action === 'attach' && g.near) {
        const { status: _s, haystack: _h, ...base } = g.near.v;
        await saveLocalVenue({
          ...base,
          photos: [...base.photos, ...g.photos],
          sports: [...new Set([...base.sports.filter((s) => s !== 'other' || !g.sports.length), ...g.sports])],
          verifiedAt: checkedOn,
          source: base.source === 'osm' ? 'visit' : base.source,
          updatedAt: now,
        });
      } else {
        if (!g.sports.length) continue; // needs a sport
        const district = findDistrict(g.lat, g.lng, districts);
        const v: Venue = {
          id: newId('v_'),
          name: g.name.trim(),
          sports: g.sports,
          kind: g.sports.some((s) => s === 'football' || s === 'basketball' || s === 'volleyball') ? 'outdoor' : 'indoor',
          lat: Math.round(g.lat * 1e6) / 1e6,
          lng: Math.round(g.lng * 1e6) / 1e6,
          photos: g.photos,
          features: [],
          source: 'visit',
          verifiedAt: checkedOn,
          createdAt: now,
          updatedAt: now,
          ...(district ? { district } : {}),
          ...(g.address ? { address: g.address } : {}),
          ...(g.settlement ? { settlement: g.settlement } : {}),
        };
        await saveLocalVenue(v);
      }
      update(g.key, { saved: true });
      n++;
    }
    setSaved(n);
    onDone();
  };

  const pending = groups.filter((g) => !g.saved);
  const needSport = pending.filter((g) => g.action === 'new' && !g.sports.length).length;

  return (
    <div className="page">
      <header className="form-head">
        <button className="btn btn--ghost" onClick={() => goBack('/data')}>
          <UiIcon name="back" /> {t('data')}
        </button>
        <h2><UiIcon name="camera" size={22} /> {t('batchTitle')}</h2>
        <span />
      </header>
      <section>
        <p className="hint">{t('batchHint')}</p>
        <button className="btn btn--primary" onClick={() => input.current?.click()} disabled={!!progress}>
          <UiIcon name="gallery" /> {groups.length ? t('batchMore') : t('batchPick')}
        </button>
        <input ref={input} type="file" accept="image/*" multiple hidden onChange={(e) => void load(e.target.files).then(() => (e.target.value = ''))} />
        {progress && (
          <p className="muted">
            {t('batchReading', { done: progress.done, total: progress.total })}
          </p>
        )}
        {noGps.length > 0 && <p className="warn">{t('batchNoGps', { n: noGps.length })}</p>}
        {saved !== undefined && <p className="note">{t('batchSaved', { n: saved })}</p>}
      </section>

      {pending.map((g, i) => (
        <section key={g.key} className="batch-group">
          <div className="batch-head">
            <strong>
              {t('batchPlace', { n: i + 1 })} · {g.photos.length} <UiIcon name="camera" size={15} />
            </strong>
            <span className="muted">
              {g.address ?? `${g.lat.toFixed(5)}, ${g.lng.toFixed(5)}`}
              {g.takenAt ? ` · ${new Date(g.takenAt).toLocaleDateString(lang === 'zh' ? 'zh-CN' : lang)}` : ''}
            </span>
          </div>
          <div className="photo-row">
            {g.photos.map((id) => (
              <div key={id} className="photo-thumb">
                <Photo id={id} thumb alt="" />
              </div>
            ))}
          </div>
          {g.near && (
            <div className="segmented batch-choice">
              <button className={g.action === 'attach' ? 'on' : ''} onClick={() => update(g.key, { action: 'attach' })}>
                <UiIcon name="plus" /> {t('batchAttach', { name: displayName(g.near.v, lang), dist: formatDistance(g.near.d, t) })}
              </button>
              <button className={g.action === 'new' ? 'on' : ''} onClick={() => update(g.key, { action: 'new' })}>
                🆕 {t('batchNew')}
              </button>
            </div>
          )}
          {g.action !== 'skip' && (
            <>
              <div className="chips">
                {SPORTS.map((s) => (
                  <button
                    key={s.id}
                    className={`chip ${g.sports.includes(s.id) ? 'chip--on' : ''}`}
                    style={{ '--c': s.color } as React.CSSProperties}
                    aria-pressed={g.sports.includes(s.id)}
                    onClick={() => update(g.key, { sports: g.sports.includes(s.id) ? g.sports.filter((x) => x !== s.id) : [...g.sports, s.id] })}
                  >
                    <SportLabel id={s.id} />
                  </button>
                ))}
              </div>
              {g.action === 'new' && (
                <input className="batch-name" value={g.name} placeholder={t('namePlaceholder')} aria-label={t('name')} onChange={(e) => update(g.key, { name: e.target.value })} />
              )}
            </>
          )}
          <button className="btn btn--link" onClick={() => update(g.key, { action: g.action === 'skip' ? 'new' : 'skip' })}>
            {g.action === 'skip' ? t('batchUndoSkip') : t('batchSkip')}
          </button>
        </section>
      ))}

      {pending.length > 0 && (
        <section>
          {needSport > 0 && <p className="hint">{t('batchNeedSport', { n: needSport })}</p>}
          <button className="btn btn--primary btn--wide" onClick={() => void saveAll()}>
            <UiIcon name="check" /> {t('batchSave')}
          </button>
        </section>
      )}
    </div>
  );
}
