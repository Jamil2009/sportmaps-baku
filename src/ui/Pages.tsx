import { useState } from 'react';
import { DISTRICTS, SPORTS } from '../core/catalog';
import { displayName } from '../core/naming';
import { distance } from '../core/geo';
import type { ListedCoach, ListedVenue, SportId } from '../core/types';
import { useLang } from '../i18n';
import { go, goBack, catalogLink } from '../router';
import { formatDistance, SportIcon, UiIcon } from './bits';
import { RADII, type Near } from './near';

const PAGE = 50;

/**
 * The owner's field worklist: places not checked in person yet, nearest first. Each row opens
 * the edit form (to add photos and details) or hides a place that does not exist.
 */
export function CheckList({
  venues,
  near,
  onHide,
}: {
  venues: ListedVenue[];
  near: Near | undefined;
  onHide: (v: ListedVenue) => void;
}) {
  const { t, lang } = useLang();
  const [radius, setRadius] = useState(3);
  const [limit, setLimit] = useState(PAGE);
  const rows = near
    ? venues
        .map((v) => ({ v, d: distance(near.lat, near.lng, v.lat, v.lng) }))
        .filter((x) => !radius || x.d <= radius * 1000)
        .sort((a, b) => a.d - b.d)
    : [];
  const todo = rows.filter((x) => !x.v.verifiedAt);
  return (
    <div className="page">
      <header className="form-head">
        <button className="btn btn--ghost" onClick={() => goBack('/data')}>
          <UiIcon name="back" /> {t('data')}
        </button>
        <h2><UiIcon name="done" size={22} /> {t('toCheck')}</h2>
        <span />
      </header>
      <section>
        <p className="hint">{t('toCheckHint')}</p>
        {!near ? (
          <p className="warn">
            {t('setPointFirst')}{' '}
            <a href="#/">{t('map')} <UiIcon name="next" size={16} /></a>
          </p>
        ) : (
          <>
            <div className="check-head">
              <strong><UiIcon name="pin" size={16} /> {near.label ?? t('myLocation')}</strong>
              <select value={radius} aria-label={t('radius')} onChange={(e) => setRadius(Number(e.target.value))}>
                {RADII.map((r) => (
                  <option key={r} value={r}>
                    {t('withinKm', { km: r })}
                  </option>
                ))}
                <option value={0}>{t('anyRadius')}</option>
              </select>
            </div>
            <div className="progress" role="img" aria-label={t('checkProgress', { done: rows.length - todo.length, total: rows.length })}>
              <div style={{ width: `${rows.length ? ((rows.length - todo.length) / rows.length) * 100 : 0}%` }} />
            </div>
            <p className="muted">{t('checkProgress', { done: rows.length - todo.length, total: rows.length })}</p>
            {todo.slice(0, limit).map(({ v, d }) => (
              <div key={v.id} className="card check-row">
                <div className="card-body">
                  <div className="card-title">
                    <span>{displayName(v, lang)}</span>
                    <span className="card-dist">{formatDistance(d, t)}</span>
                  </div>
                  <div className="card-meta">
                    {v.sports.map((s) => (
                      <SportIcon key={s} id={s} size={18} />
                    ))}
                    {v.address ? ` · ${v.address}` : ''}
                  </div>
                  <div className="check-actions">
                    <a className="btn btn--small" href={`https://www.google.com/maps/dir/?api=1&destination=${v.lat},${v.lng}`} target="_blank" rel="noopener noreferrer">
                      <UiIcon name="route" /> {t('route')}
                    </a>
                    <button className="btn btn--small btn--primary" onClick={() => go(`/edit/${encodeURIComponent(v.id)}`)}>
                      <UiIcon name="check" /> {t('checkIt')}
                    </button>
                    <button className="btn btn--small btn--ghost btn--danger" onClick={() => onHide(v)}>
                      {t('hide')}
                    </button>
                  </div>
                </div>
              </div>
            ))}
            {todo.length > limit && (
              <button className="btn btn--ghost btn--wide" onClick={() => setLimit(limit + PAGE)}>
                {t('showMore')}
              </button>
            )}
          </>
        )}
      </section>
    </div>
  );
}

function Bars({ rows }: { rows: { label: string; sport?: SportId; total: number; done: number; color?: string }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.total));
  return (
    <table className="bars">
      <tbody>
        {rows.map((r) => (
          <tr key={r.label}>
            <th scope="row">
              {r.sport && <SportIcon id={r.sport} size={18} />} {r.label}
            </th>
            <td>
              <div className="bar" style={{ width: `${(r.total / max) * 100}%`, '--c': r.color ?? 'var(--icon)' } as React.CSSProperties}>
                <div className="bar-done" style={{ width: `${r.total ? (r.done / r.total) * 100 : 0}%` }} />
              </div>
            </td>
            <td className="num">
              {r.done > 0 ? `${r.done} ✓ / ` : ''}
              {r.total}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** What the project is, with live numbers (useful for the portfolio too). */
export function AboutPage({ venues, coaches }: { venues: ListedVenue[]; coaches: ListedCoach[] }) {
  const { t, lang } = useLang();
  const verified = venues.filter((v) => v.verifiedAt).length;
  const withPhotos = venues.filter((v) => v.photos.length).length;
  const sections = venues.reduce((n, v) => n + (v.sections ?? []).filter((s) => s.sessions.length).length, 0);
  const byDistrict = DISTRICTS.map((d) => {
    const list = venues.filter((v) => v.district === d.id);
    return { label: d.names[lang], total: list.length, done: list.filter((v) => v.verifiedAt).length };
  }).sort((a, b) => b.total - a.total);
  const bySport = SPORTS.filter((s) => s.id !== 'other')
    .map((s) => {
      const list = venues.filter((v) => v.sports.includes(s.id));
      return { label: s.names[lang], sport: s.id, total: list.length, done: list.filter((v) => v.verifiedAt).length, color: s.color };
    })
    .filter((r) => r.total > 0)
    .sort((a, b) => b.total - a.total);
  const stats: [string, number][] = [
    [t('statsTotal'), venues.length],
    [t('statsVerified'), verified],
    [t('statsPhotos'), withPhotos],
    [t('statsSections'), sections],
    [t('statsCoaches'), coaches.length],
  ];
  return (
    <div className="page">
      <header className="form-head">
        <button className="btn btn--ghost" onClick={() => goBack('/')}>
          <UiIcon name="back" /> {t('map')}
        </button>
        <h2>{t('about')}</h2>
        <span />
      </header>
      <section className="about">
        <h1>
          <img src="./icon.svg" alt="" width={40} height={40} /> {t('aboutTitle')}
        </h1>
        <p>{t('aboutText')}</p>
        {import.meta.env.PROD && (
          <p>
            <a href={catalogLink(lang)}><UiIcon name="catalog" size={16} /> {t('catalog')}</a>
          </p>
        )}
        <div className="stats">
          {/* A row of zeros says nothing: a number appears once there is something to count. */}
          {stats.filter(([, n]) => n > 0).map(([label, n]) => (
            <div key={label} className="stat">
              <strong>{n}</strong>
              <span>{label}</span>
            </div>
          ))}
        </div>
        <h3>{t('byDistrict')}</h3>
        <Bars rows={byDistrict} />
        <h3>{t('bySport')}</h3>
        <Bars rows={bySport} />
        <p className="muted"><UiIcon name="lock" size={16} /> {t('privacyNote')}</p>
        <p className="muted">
          <UiIcon name="map" size={16} /> {t('dataSources')} ·{' '}
          <a href="https://github.com/Jamil2009/sportmaps-baku" target="_blank" rel="noopener noreferrer">
            {t('sourceCode')}
          </a>
        </p>
      </section>
    </div>
  );
}
