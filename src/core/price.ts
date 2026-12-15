import type { Venue } from './types';

/** A price older than this is shown as "not updated for a long time". */
export const STALE_DAYS = 183;

export const priceSigns = (level: 1 | 2 | 3) => '₼'.repeat(level);

export function isPriceStale(checkedAt: string | undefined, now: Date): boolean {
  if (!checkedAt) return true;
  const days = (now.getTime() - new Date(`${checkedAt}T12:00:00`).getTime()) / 86400000;
  return days > STALE_DAYS;
}

/** "дек. 2026" / "Dec 2026": the month is enough for a price. */
export const monthLabel = (date: string, locale: string) =>
  new Date(`${date}T12:00:00`).toLocaleDateString(locale, { month: 'short', year: 'numeric' });

/** Filter: 0 = any, -1 = free only, 1..3 = up to that level (free places count as cheapest). */
export function fitsPrice(v: Venue, max: number): boolean {
  if (!max) return true;
  if (max === -1) return !!v.free;
  if (v.free) return true;
  return v.priceLevel !== undefined && v.priceLevel <= max;
}
