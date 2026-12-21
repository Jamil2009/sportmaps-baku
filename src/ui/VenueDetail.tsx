import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { DISTRICT_BY_ID, FEATURES, KINDS, SPORT_BY_ID } from '../core/catalog';
import { displayName } from '../core/data';
import { nearestMetro } from '../core/geo';
import { formatPhone, whatsappLink } from '../core/phone';
import type { ListedCoach, ListedVenue, MetroStation } from '../core/types';
import { useLang } from '../i18n';
import { go, venueLink } from '../router';
import { formatDistance, OpenBadge, Photo, PriceFact, SportChip, SportIcon, StatusBadge, UiIcon } from './bits';
import { isFavorite, toggleFavorite } from '../core/favorites';
import { FEATURE_ICON, type UiIconName } from './uiIcons';
import { onlineEnabled } from '../core/online';
import { SectionsView, TodayLine } from './SectionsView';

interface Props {
  venue: ListedVenue;
  metro: MetroStation[];
  coaches: ListedCoach[];
  onClose: () => void;
  onDelete: (v: ListedVenue) => void;
  onShare: (url: string, title: string) => void;
}

export function VenueDetail({ venue: v, metro, coaches, onClose, onDelete, onShare }: Props) {
  const { t, lang } = useLang();
  const [big, setBig] = useState<string>();
  const [fav, setFav] = useState(() => isFavorite(v.id));
  useEffect(() => setFav(isFavorite(v.id)), [v.id]);
  const name = displayName(v, lang, t('unnamed'));
  const station = nearestMetro(v.lat, v.lng, metro);
  const stationName = station ? (lang === 'ru' ? station.station.ru : lang === 'az' ? undefined : station.station.en) ?? station.station.name : '';
  const kind = KINDS.find((k) => k.id === v.kind)?.names[lang];

  const share = () => onShare(venueLink(v.id, lang), name);

  const titleRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    titleRef.current?.focus({ preventScroll: true });
  }, [v.id]);

  // Photo viewer: Escape closes it and focus goes to its close button.
  const closeBtn = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!big) return;
    closeBtn.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setBig(undefined);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [big]);

  const rows: [string, UiIconName, string | undefined][] = [
    [t('address'), 'pin', [v.address, v.settlement].filter(Boolean).join(', ') || undefined],
    [t('landmark'), 'flag', v.landmark],
    [t('hours'), 'clock', v.hours],
    [t('pitchSize'), 'catalog', v.pitchSize],
    [t('surface'), 'catalog', v.surface],
  ];

  return (
    <article className="detail">
      <div className="sheet-handle" aria-hidden="true" />
      <div className="detail-top">
        <button className="btn btn--ghost" onClick={onClose}>
          <UiIcon name="back" /> {t('back')}
        </button>
        <div className="spacer" />
        <button
          className={`btn btn--ghost fav-btn ${fav ? 'fav-btn--on' : ''}`}
          aria-pressed={fav}
          aria-label={fav ? t('favorited') : t('favorite')}
          title={fav ? t('favorited') : t('favorite')}
          onClick={() => setFav(toggleFavorite(v.id))}
        >
          <UiIcon name={fav ? 'starFilled' : 'star'} size={20} /> <span className="hide-sm">{fav ? t('favorited') : t('favorite')}</span>
        </button>
        <button className="btn btn--ghost" onClick={() => go(`/edit/${encodeURIComponent(v.id)}`)}>
          <UiIcon name="edit" /> {t('edit')}
        </button>
      </div>

      {v.photos.length === 0 && (
        <div className="detail-hero" style={{ '--c': SPORT_BY_ID[v.sports[0] ?? 'other'].color } as React.CSSProperties} aria-hidden="true">
          {v.sports
            .filter((x) => x !== 'other' || v.sports.length === 1)
            .slice(0, 3)
            .map((x) => (
              <SportIcon key={x} id={x} size={56} badge />
            ))}
        </div>
      )}
      {v.photos.length > 0 && (
        <div className="gallery">
          {v.photos.map((id) => (
            <button key={id} className="gallery-item" onClick={() => setBig(id)}>
              <Photo id={id} thumb={v.photos.length > 1} alt={name} />
            </button>
          ))}
        </div>
      )}

      {/* Focus moves here when a place opens, so keyboard and screen-reader users land on it. */}
      <h2 className="detail-title" tabIndex={-1} ref={titleRef}>
        {name}
      </h2>
      <div className="detail-sub">
        {kind}
        {v.district ? ` · ${DISTRICT_BY_ID[v.district].names[lang]}` : ''}
      </div>
      <StatusBadge v={v} />
      <TodayLine sections={v.sections} />
      <OpenBadge hours={v.hours} />
      <div className="chips">
        {v.sports.map((s) => (
          <SportChip key={s} id={s} />
        ))}
      </div>

      {/* Big tap targets: on a phone these are what people use most. */}
      <div className="action-row">
        <a className="action action--primary" href={`https://www.google.com/maps/dir/?api=1&destination=${v.lat},${v.lng}`} target="_blank" rel="noopener noreferrer">
          <UiIcon name="route" size={22} />
          {t('route')}
        </a>
        {v.phone && (
          <a className="action" href={`tel:${v.phone}`}>
            <UiIcon name="phone" size={22} />
            {t('call')}
          </a>
        )}
        {v.whatsapp && (
          <a className="action" href={whatsappLink(v.whatsapp)} target="_blank" rel="noopener noreferrer">
            <UiIcon name="whatsapp" size={22} />
            {t('whatsapp')}
          </a>
        )}
        {v.instagram && (
          <a className="action" href={`https://instagram.com/${v.instagram}`} target="_blank" rel="noopener noreferrer">
            <UiIcon name="instagram" size={22} />
            Instagram
          </a>
        )}
        {v.website && (
          <a className="action" href={v.website} target="_blank" rel="noopener noreferrer">
            <UiIcon name="website" size={22} />
            {t('website')}
          </a>
        )}
        {v.mapsUrl && (
          <a className="action" href={v.mapsUrl} target="_blank" rel="noopener noreferrer" title={t('googleMapsHint')}>
            <UiIcon name="maps" size={22} />
            Google Maps
          </a>
        )}
        <button className="action" onClick={share}>
          <UiIcon name="share" size={22} />
          {t('share')}
        </button>
      </div>

      <dl className="facts">
        {station && (
          <div className="fact">
            <dt>
              <UiIcon name="metro" size={18} />
            </dt>
            <dd>{t('metroNear', { name: stationName, dist: formatDistance(station.metres, t) })}</dd>
          </div>
        )}
        {rows
          .filter(([, , val]) => val)
          .map(([label, icon, val]) => (
            <div key={label} className="fact">
              <dt title={label}>
                <UiIcon name={icon} size={18} />
                <span className="sr-only">{label}</span>
              </dt>
              <dd>{val}</dd>
            </div>
          ))}
        {(v.free || v.priceLevel || v.price || v.sections?.some((s) => s.price)) && (
          <div className="fact">
            <dt title={t('price')}>
              <UiIcon name="cash" size={18} />
              <span className="sr-only">{t('price')}</span>
            </dt>
            <dd>
              <PriceFact venue={v} />
            </dd>
          </div>
        )}
        {v.phone && (
          <div className="fact">
            <dt title={t('phone')}>
              <UiIcon name="phone" size={18} />
              <span className="sr-only">{t('phone')}</span>
            </dt>
            <dd>
              <a href={`tel:${v.phone}`}>{formatPhone(v.phone)}</a>
            </dd>
          </div>
        )}
      </dl>

      {v.sections && v.sections.length > 0 && <SectionsView sections={v.sections} coaches={coaches} priceCheckedAt={v.priceCheckedAt} />}

      {v.features.length > 0 && (
        <div className="chips">
          {FEATURES.filter((f) => v.features.includes(f.id)).map((f) => (
            <span key={f.id} className="chip chip--static">
              <UiIcon name={FEATURE_ICON[f.id] ?? 'check'} size={16} /> {f.names[lang]}
            </span>
          ))}
        </div>
      )}

      {v.description && <p className="description">{v.description}</p>}

      {/* Visitors keep the map right: closed, new phone, other hours, new photos. */}
      {onlineEnabled && v.status !== 'draft' && (
        <button className="btn btn--wide report-btn" onClick={() => go(`/report/${encodeURIComponent(v.id)}`)}>
          <UiIcon name="flag" /> {t('report')}
        </button>
      )}

      <div className="detail-foot">
        {v.sourceUrl && (
          <a href={v.sourceUrl} target="_blank" rel="noopener noreferrer">
            {t('sourceLink', { site: new URL(v.sourceUrl).hostname.replace(/^www\./, '') })}
          </a>
        )}
        {v.osmId && (
          <a href={`https://www.openstreetmap.org/${v.osmId}`} target="_blank" rel="noopener noreferrer">
            {t('viewOnOsm')}
          </a>
        )}
        <button className="btn btn--link btn--danger" onClick={() => onDelete(v)}>
          {v.source === 'osm' ? t('hide') : t('delete')}
        </button>
      </div>

      {big &&
        createPortal(
        <div className="lightbox" role="dialog" aria-modal="true" aria-label={name} onClick={() => setBig(undefined)}>
          <Photo id={big} thumb={false} alt={name} />
          <button ref={closeBtn} className="btn lightbox-close" aria-label={t('close')} onClick={() => setBig(undefined)}>
            <UiIcon name="close" size={22} />
          </button>
        </div>,
          // On top of everything (the phone sheet sits under the top bar otherwise).
          document.body,
        )}
    </article>
  );
}
