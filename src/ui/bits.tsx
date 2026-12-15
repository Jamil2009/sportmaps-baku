import { useEffect, useState } from 'react';
import { SPORT_BY_ID } from '../core/catalog';
import { roundDistance } from '../core/geo';
import { openStatus } from '../core/hours';
import { isPriceStale, monthLabel, priceSigns } from '../core/price';
import { photoUrl } from '../core/photos';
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

export function SportChip({ id }: { id: SportId }) {
  const { lang } = useLang();
  const s = SPORT_BY_ID[id];
  return (
    <span className="chip chip--static" style={{ '--c': s.color } as React.CSSProperties}>
      {s.emoji} {s.names[lang]}
    </span>
  );
}

export const formatDistance = (metres: number, t: T) => {
  const d = roundDistance(metres);
  return `${d.value} ${t(d.unit)}`;
};

export function StatusBadge({ v }: { v: ListedVenue }) {
  const { t, lang } = useLang();
  if (v.status === 'draft') return <span className="badge badge--draft">✎ {t('draft')}</span>;
  if (v.verifiedAt)
    return (
      <span className="badge badge--ok">
        ✓ {t('verified', { date: new Date(v.verifiedAt).toLocaleDateString(lang === 'zh' ? 'zh-CN' : lang) })}
      </span>
    );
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
  const s = openStatus(hours, new Date());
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
