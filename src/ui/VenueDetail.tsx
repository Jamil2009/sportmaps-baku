import { useState } from 'react';
import { DISTRICT_BY_ID, FEATURES, KINDS } from '../core/catalog';
import { displayName } from '../core/data';
import { nearestMetro } from '../core/geo';
import { formatPhone, whatsappLink } from '../core/phone';
import type { ListedCoach, ListedVenue, MetroStation } from '../core/types';
import { useLang } from '../i18n';
import { go, venueLink } from '../router';
import { formatDistance, Photo, SportChip, StatusBadge } from './bits';
import { SectionsView, TodayLine } from './SectionsView';

interface Props {
  venue: ListedVenue;
  metro: MetroStation[];
  coaches: ListedCoach[];
  onClose: () => void;
  onDelete: (v: ListedVenue) => void;
  toast: (msg: string) => void;
}

export function VenueDetail({ venue: v, metro, coaches, onClose, onDelete, toast }: Props) {
  const { t, lang } = useLang();
  const [big, setBig] = useState<string>();
  const name = displayName(v, lang, t('unnamed'));
  const station = nearestMetro(v.lat, v.lng, metro);
  const stationName = station ? (lang === 'ru' ? station.station.ru : lang === 'az' ? undefined : station.station.en) ?? station.station.name : '';
  const kind = KINDS.find((k) => k.id === v.kind)?.names[lang];

  const share = async () => {
    const url = venueLink(v.id);
    if (navigator.share) {
      try {
        await navigator.share({ title: name, url });
        return;
      } catch {
        // cancelled: fall through to copy
      }
    }
    await navigator.clipboard?.writeText(url);
    toast(t('linkCopied'));
  };

  const rows: [string, string | undefined][] = [
    [t('address'), [v.address, v.settlement].filter(Boolean).join(', ') || undefined],
    [t('landmark'), v.landmark],
    [t('hours'), v.hours],
    [t('price'), v.free ? t('free') : v.price],
    [t('pitchSize'), v.pitchSize],
    [t('surface'), v.surface],
  ];

  return (
    <article className="detail">
      <div className="detail-top">
        <button className="btn btn--ghost" onClick={onClose}>
          ← {t('back')}
        </button>
        <div className="spacer" />
        <button className="btn btn--ghost" onClick={() => go(`/edit/${encodeURIComponent(v.id)}`)}>
          ✎ {t('edit')}
        </button>
      </div>

      {v.photos.length > 0 && (
        <div className="gallery">
          {v.photos.map((id) => (
            <button key={id} className="gallery-item" onClick={() => setBig(id)}>
              <Photo id={id} thumb={v.photos.length > 1} alt={name} />
            </button>
          ))}
        </div>
      )}

      <h2 className="detail-title">{name}</h2>
      <div className="detail-sub">
        {kind}
        {v.district ? ` · ${DISTRICT_BY_ID[v.district].names[lang]}` : ''}
      </div>
      <StatusBadge v={v} />
      <TodayLine sections={v.sections} />
      <div className="chips">
        {v.sports.map((s) => (
          <SportChip key={s} id={s} />
        ))}
      </div>

      <div className="actions">
        {v.phone && (
          <a className="btn" href={`tel:${v.phone}`}>
            📞 {t('call')}
          </a>
        )}
        {v.whatsapp && (
          <a className="btn" href={whatsappLink(v.whatsapp)} target="_blank" rel="noopener noreferrer">
            💬 {t('whatsapp')}
          </a>
        )}
        {v.instagram && (
          <a className="btn" href={`https://instagram.com/${v.instagram}`} target="_blank" rel="noopener noreferrer">
            📷 @{v.instagram}
          </a>
        )}
        {v.website && (
          <a className="btn" href={v.website} target="_blank" rel="noopener noreferrer">
            🌐 {t('website')}
          </a>
        )}
        <a
          className="btn btn--primary"
          href={`https://www.google.com/maps/dir/?api=1&destination=${v.lat},${v.lng}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          🧭 {t('route')}
        </a>
        <button className="btn" onClick={() => void share()}>
          🔗 {t('share')}
        </button>
      </div>

      <dl className="facts">
        {station && (
          <div className="fact">
            <dt>🚇</dt>
            <dd>{t('metroNear', { name: stationName, dist: formatDistance(station.metres, t) })}</dd>
          </div>
        )}
        {rows
          .filter(([, val]) => val)
          .map(([label, val]) => (
            <div key={label} className="fact">
              <dt>{label}</dt>
              <dd>{val}</dd>
            </div>
          ))}
        {v.phone && (
          <div className="fact">
            <dt>{t('phone')}</dt>
            <dd>
              <a href={`tel:${v.phone}`}>{formatPhone(v.phone)}</a>
            </dd>
          </div>
        )}
      </dl>

      {v.sections && v.sections.length > 0 && <SectionsView sections={v.sections} coaches={coaches} />}

      {v.features.length > 0 && (
        <div className="chips">
          {FEATURES.filter((f) => v.features.includes(f.id)).map((f) => (
            <span key={f.id} className="chip chip--static">
              {f.emoji} {f.names[lang]}
            </span>
          ))}
        </div>
      )}

      {v.description && <p className="description">{v.description}</p>}

      <div className="detail-foot">
        {v.osmId && (
          <a href={`https://www.openstreetmap.org/${v.osmId}`} target="_blank" rel="noopener noreferrer">
            {t('viewOnOsm')}
          </a>
        )}
        <button className="btn btn--link btn--danger" onClick={() => onDelete(v)}>
          {v.source === 'osm' ? t('hide') : t('delete')}
        </button>
      </div>

      {big && (
        <div className="lightbox" role="dialog" aria-label={name} onClick={() => setBig(undefined)}>
          <Photo id={big} thumb={false} alt={name} />
          <button className="btn lightbox-close" aria-label={t('close')}>
            ✕
          </button>
        </div>
      )}
    </article>
  );
}
