import { useEffect, useState } from 'react';
import { SPORT_BY_ID } from '../core/catalog';
import { roundDistance } from '../core/geo';
import { bakuNow, openStatus } from '../core/hours';
import { isPriceStale, monthLabel, priceSigns } from '../core/price';
import { photoUrl } from '../core/photos';
import { sportSvg } from '../core/sportIcons';
import { UI_ICONS, type UiIconName } from './uiIcons';
import type { ListedVenue, SportId, Venue } from '../core/types';
import { useLang, type T } from '../i18n';

export function Photo({ id, thumb, alt, className }: { id: string; thumb: boolean; alt: string; className?: string }) {
  const [src, setSrc] = useState<string>();
  useEffect(() => {
    let live = true;
    void photoUrl(id, thumb).then((u) => live && setSrc(u));
    return () => {
      live = false;
    };
  }, [id, thumb]);
  return src ? <img src={src} alt={alt} className={className} loading="lazy" decoding="async" /> : <div className={`${className ?? ''} photo-skeleton`} />;
}

/**
 * A sport's icon. Plain: drawn in the sport's colour, for chips and text. badge: white on a circle
 * of the sport's colour (list cards, headers). The markup is our own constant, never user text.
 */
export function SportIcon({ id, size = 18, badge = false, className }: { id: SportId; size?: number; badge?: boolean; className?: string }) {
  const color = SPORT_BY_ID[id]?.color ?? SPORT_BY_ID.other.color;
  return (
    <span
      className={`sport-ico${badge ? ' sport-ico--badge' : ''}${className ? ` ${className}` : ''}`}
      style={{ '--c': color, ...(badge ? { width: size, height: size } : {}) } as React.CSSProperties}
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: sportSvg(id, badge ? Math.round(size * 0.58) : size) }}
    />
  );
}

/** An interface icon (Tabler), drawn in the colour of the text around it. */
export function UiIcon({ name, size = 18, className }: { name: UiIconName; size?: number; className?: string }) {
  const filled = name === 'starFilled' || name === 'heartFilled';
  return (
    <span
      className={`ui-ico${className ? ` ${className}` : ''}`}
      aria-hidden="true"
      dangerouslySetInnerHTML={{
        __html: `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="${filled ? 'currentColor' : 'none'}" stroke="${filled ? 'none' : 'currentColor'}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" focusable="false">${UI_ICONS[name]}</svg>`,
      }}
    />
  );
}

/** Icon + name, the usual way to show a sport in a chip or a button. */
export function SportLabel({ id }: { id: SportId }) {
  const { lang } = useLang();
  return (
    <>
      <SportIcon id={id} />
      {SPORT_BY_ID[id].names[lang]}
    </>
  );
}

export function SportChip({ id }: { id: SportId }) {
  const s = SPORT_BY_ID[id];
  return (
    <span className="chip chip--static" style={{ '--c': s.color } as React.CSSProperties}>
      <SportLabel id={id} />
    </span>
  );
}

export const formatDistance = (metres: number, t: T) => {
  const d = roundDistance(metres);
  return `${d.value} ${t(d.unit)}`;
};

/** Minutes on foot (streets are about 1.3 × the straight line, 80 m a minute); only for real walks. */
export const onFoot = (metres: number): number | undefined => (metres <= 2500 ? Math.max(1, Math.round((metres * 1.3) / 80)) : undefined);

/** quiet: only the good news (checked, draft, suggested) — for lists, where "not checked yet"
 *  on almost every card would be noise. */
export function StatusBadge({ v, quiet = false }: { v: ListedVenue; quiet?: boolean }) {
  const { t, lang } = useLang();
  if (v.status === 'draft') return (
      <span className="badge badge--draft">
        <UiIcon name="edit" size={13} /> {t('draft')}
      </span>
    );
  if (v.verifiedAt)
    return (
      <span className="badge badge--ok">
        <UiIcon name="check" size={13} /> {t('verified', { date: new Date(v.verifiedAt).toLocaleDateString(lang === 'zh' ? 'zh-CN' : lang) })}
      </span>
    );
  if (quiet && v.source !== 'community') return null;
  return (
    <span className="badge badge--muted">
      {v.source === 'osm' ? t('fromOsm') : v.source === 'community' ? t('fromCommunity') : t('notVerified')}
    </span>
  );
}

export function useToast(): [string | undefined, (msg: string) => void] {
  const [msg, setMsg] = useState<string>();
  useEffect(() => {
    if (!msg) return;
    const id = setTimeout(() => setMsg(undefined), 2600);
    return () => clearTimeout(id);
  }, [msg]);
  return [msg, setMsg];
}

/** "Open until 22:00" / "Closed · opens at 09:00", from the venue's opening hours. */
export function OpenBadge({ hours }: { hours: string | undefined }) {
  const { t } = useLang();
  const s = openStatus(hours, bakuNow());
  if (!s) return null;
  if (s.open)
    return <span className="open-badge open-badge--open">● {s.allDay ? t('openAllDay') : t('openUntil', { time: s.until ?? '' })}</span>;
  return <span className="open-badge">● {s.opensAt ? t('opensAt', { time: s.opensAt }) : t('closedNow')}</span>;
}

/**
 * Prices are approximate by nature: the level (₼ … ₼₼₼), the exact figure with "≈" and the month
 * it was written down, greyed out after half a year, and a reminder to call.
 */
export function PriceFact({ venue: v }: { venue: Venue }) {
  const { t, lang } = useLang();
  if (v.free) return <>{t('free')}</>;
  const stale = isPriceStale(v.priceCheckedAt, new Date());
  const anyPrice = !!v.price || !!v.sections?.some((s) => s.price);
  return (
    <span className="price-fact">
      {v.priceLevel && (
        <span className="price-level">
          {priceSigns(v.priceLevel)} {t(`level${v.priceLevel}` as 'level1')}
        </span>
      )}
      {v.price && <span className={stale ? 'price-stale' : ''}>≈ {v.price}</span>}
      {anyPrice && v.priceCheckedAt && (
        <small className={stale ? 'price-stale' : 'muted'}>
          {t('priceAsOf', { date: monthLabel(v.priceCheckedAt, lang === 'zh' ? 'zh-CN' : lang) })}
          {stale ? ` · ${t('priceStale')}` : ''}
        </small>
      )}
      {anyPrice && <small className="muted">{t('priceMayChange')}</small>}
    </span>
  );
}
