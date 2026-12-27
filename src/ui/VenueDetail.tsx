import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { DISTRICT_BY_ID, FEATURES, KINDS } from '../core/catalog';
import { displayName, hasOwnName } from '../core/naming';
import { distance, nearestMetro } from '../core/geo';
import { hoursTable } from '../core/hours';
import { fold } from '../core/search';
import { formatDays } from '../core/schedule';
import { formatPhone, whatsappLink } from '../core/phone';
import type { ListedCoach, ListedVenue, MetroStation, SportId } from '../core/types';
import { useLang } from '../i18n';
import { go, venueLink } from '../router';
import { formatDistance, onFoot, OpenBadge, Photo, PriceFact, SportChip, StatusBadge, UiIcon } from './bits';
import { isFavorite, toggleFavorite } from '../core/favorites';
import { FEATURE_ICON, type UiIconName } from './uiIcons';
import { onlineEnabled, type ReportKind } from '../core/online';
import { VenueRow } from './Browse';
import { CourtArt } from './CourtArt';
import type { Near } from './near';
import { SectionsView, TodayLine } from './SectionsView';

interface Props {
  venue: ListedVenue;
  /** For "Nearby". */
  venues: ListedVenue[];
  /** Where the user is, for the distance and the walk. */
  near: Near | undefined;
  /** Edit and delete are for the site's owner; visitors report a problem instead. */
  owner: boolean;
  metro: MetroStation[];
  coaches: ListedCoach[];
  onClose: () => void;
  onDelete: (v: ListedVenue) => void;
  onShare: (url: string, title: string) => void;
}

export function VenueDetail({ venue: v, venues, near, owner, metro, coaches, onClose, onDelete, onShare }: Props) {
  const { t, lang } = useLang();
  const [big, setBig] = useState<string>();
  const [fav, setFav] = useState(() => isFavorite(v.id));
  useEffect(() => setFav(isFavorite(v.id)), [v.id]);
  const name = displayName(v, lang);
  const station = nearestMetro(v.lat, v.lng, metro);
  const stationName = station ? (lang === 'ru' ? station.station.ru : lang === 'az' ? undefined : station.station.en) ?? station.station.name : '';
  const kind = KINDS.find((k) => k.id === v.kind)?.names[lang];

  const own = hasOwnName(v);
  const away = near && distance(near.lat, near.lng, v.lat, v.lng);
  const missing = (
    [
      [!v.hours && v.kind !== 'outdoor', 'hours', 'clock', t('addHours')],
      [!v.phone && v.kind !== 'outdoor', 'phone', 'phone', t('addPhoneNo')],
      [!v.photos.length, 'photos', 'camera', t('addPhotosShort')],
    ] as [boolean, ReportKind, UiIconName, string][]
  )
    .filter(([gone]) => gone)
    .map(([, ...rest]) => rest);
  // Others nearby, first of the same sport: this one may be closed, full or far.
  const around = useMemo(() => {
    const mine: SportId[] = v.sports.filter((s) => s !== 'other');
    return venues
      .filter((x) => x.id !== v.id && (mine.length ? x.sports.some((s) => mine.includes(s)) : hasOwnName(x)))
      .map((x) => ({ x, d: distance(v.lat, v.lng, x.lat, x.lng) }))
      .filter(({ d }) => d < 6000)
      .sort((a, b) => a.d - b.d)
      .slice(0, 4);
  }, [v, venues]);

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
    // "m. Neftçilər" repeats the metro line above.
    [t('landmark'), 'flag', station && v.landmark && /^m(etro)?[. ]/i.test(v.landmark) && fold(v.landmark).includes(fold(station.station.name)) ? undefined : v.landmark],
    [t('hours'), 'clock', hoursTable(v.hours)?.map(([days, x]) => (x === '24/7' ? x : `${formatDays(days, lang, t('everyDay'))}: ${x || t('closed')}`)).join('\n') ?? v.hours],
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
          <UiIcon name={fav ? 'heartFilled' : 'heart'} size={22} /> <span className="hide-sm">{fav ? t('favorited') : t('favorite')}</span>
        </button>
        {owner && (
          <button className="btn btn--ghost" onClick={() => go(`/edit/${encodeURIComponent(v.id)}`)}>
            <UiIcon name="edit" /> {t('edit')}
          </button>
        )}
      </div>

      {v.photos.length === 0 && (
        <div className="hero" aria-hidden="true">
          <CourtArt sport={v.sports[0] ?? 'other'} />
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

      {onlineEnabled && v.status !== 'draft' && (
        <button type="button" className="owner-cta" onClick={() => go(`/report/${encodeURIComponent(v.id)}/addphotos`)}>
          <UiIcon name="camera" size={18} /> {t('ownerAddPhotos')}
        </button>
      )}

      {/* Focus moves here when a place opens, so keyboard and screen-reader users land on it. */}
      <h2 className="detail-title" tabIndex={-1} ref={titleRef}>
        {name}
      </h2>
      <div className="detail-sub">
        {[own && kind, v.district && DISTRICT_BY_ID[v.district].names[lang], !own && station && t('atMetro', { name: stationName })].filter(Boolean).join(' · ')}
      </div>
      <div className="detail-status">
        <OpenBadge hours={v.hours} />
        {away !== undefined && (
          <span className="away">
            <UiIcon name="walk" size={16} /> {formatDistance(away, t)}
            {onFoot(away) ? ` · ${t('onFoot', { n: onFoot(away)! })}` : ''}
          </span>
        )}
        <StatusBadge v={v} />
      </div>
      <TodayLine sections={v.sections} />
      <div className="chips">
        {(own || v.sports.length > 1 ? v.sports : []).filter((s) => s !== 'other').map((s) => (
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

      {/* Most places miss something: ask for exactly that, one tap from the answer. */}
      {onlineEnabled && v.status !== 'draft' && (
        <section className="help">
          {missing.length > 0 && (
            <>
              <h3>{t('helpTitle')}</h3>
              <p>{t('helpText')}</p>
              <div className="chips">
                {missing.map(([k, icon, label]) => (
                  <button key={k} className="chip" onClick={() => go(`/report/${encodeURIComponent(v.id)}/${k}`)}>
                    <UiIcon name={icon} /> {label}
                  </button>
                ))}
              </div>
            </>
          )}
          <button className="btn btn--link" onClick={() => go(`/report/${encodeURIComponent(v.id)}`)}>
            <UiIcon name="flag" size={16} /> {t('report')}
          </button>
        </section>
      )}

      {around.length > 0 && (
        <section className="around">
          <h3>{t('nearbySame')}</h3>
          <ul className="rows">
            {around.map(({ x, d }) => (
              <VenueRow key={x.id} v={x} d={d} metro={metro} onSelect={(id) => go(`/v/${encodeURIComponent(id)}`)} />
            ))}
          </ul>
        </section>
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
        {owner && (
          <button className="btn btn--link btn--danger" onClick={() => onDelete(v)}>
            {v.source === 'osm' ? t('hide') : t('delete')}
          </button>
        )}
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
