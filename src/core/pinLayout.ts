import { hasOwnName } from './naming';
import type { ListedVenue } from './types';

/** How much a visitor learns from a place's page: checked, photos, hours, phone, a real name. */
export const richness = (v: ListedVenue): number =>
  (v.verifiedAt ? 16 : 0) +
  (v.photos.length ? 8 : 0) +
  (v.sections?.length ? 4 : 0) +
  (v.hours ? 3 : 0) +
  (v.phone ? 3 : 0) +
  (v.address ? 1 : 0) +
  (hasOwnName(v) ? 4 : 0) +
  (v.sports[0] !== 'other' ? 2 : 0);

/** Pixels between two icons: roomier over the whole city, everything on its own when close up. */
export const gapAt = (zoom: number): number => (zoom <= 11 ? 50 : zoom <= 13 ? 44 : zoom <= 15 ? 36 : zoom === 16 ? 28 : 0);

export interface PinLayout {
  /** Drawn as an icon of the sport. */
  icons: ListedVenue[];
  /** Drawn as a small dot, because an icon has no room or has nothing to say. */
  dots: ListedVenue[];
}

/**
 * Which places get an icon at this zoom and which only a dot. The places we know most about choose
 * first; an icon needs `gap` free pixels around it. It looks at all places, not just the visible
 * ones, so panning never changes anything. Dots that would sit under an icon are left out until
 * the map is close enough to tell them apart.
 */
export function layoutPins(venues: ListedVenue[], project: (v: ListedVenue) => { x: number; y: number }, gap: number): PinLayout {
  const icons: ListedVenue[] = [];
  const waiting: { v: ListedVenue; x: number; y: number }[] = [];
  const cells = new Map<string, { x: number; y: number }[]>();
  const size = Math.max(gap, 1);
  const near = (x: number, y: number, d: number) => {
    const cx = Math.floor(x / size);
    const cy = Math.floor(y / size);
    for (let i = cx - 1; i <= cx + 1; i++)
      for (let j = cy - 1; j <= cy + 1; j++) for (const p of cells.get(`${i}:${j}`) ?? []) if (Math.hypot(p.x - x, p.y - y) < d) return true;
    return false;
  };
  const ranked = venues.map((v) => ({ v, r: richness(v) })).sort((a, b) => b.r - a.r || (a.v.id < b.v.id ? -1 : 1));
  for (const { v } of ranked) {
    const { x, y } = project(v);
    // A nameless ground of unknown sport: an icon would promise more than we know.
    const plain = v.sports[0] === 'other' && !hasOwnName(v) && !v.verifiedAt;
    if (plain || (gap && near(x, y, gap))) {
      waiting.push({ v, x, y });
      continue;
    }
    icons.push(v);
    const key = `${Math.floor(x / size)}:${Math.floor(y / size)}`;
    cells.set(key, [...(cells.get(key) ?? []), { x, y }]);
  }
  const hidden = Math.min(gap, 18);
  return { icons, dots: waiting.filter((p) => !hidden || !near(p.x, p.y, hidden)).map((p) => p.v) };
}
