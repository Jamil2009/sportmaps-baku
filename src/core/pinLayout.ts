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

/** How crowded the map may get at a zoom: calm over the whole city, everything when close up. */
export interface Density {
  /** Free pixels around a label. */
  gap: number;
  /** Places without room for a label (or without a name) may show just their sport. */
  tiles: boolean;
  /** Pixels between two dots; the ones in between appear on coming closer. */
  dotGap: number;
}
export const densityAt = (zoom: number): Density =>
  zoom <= 11
    ? { gap: 22, tiles: false, dotGap: 16 }
    : zoom <= 13
      ? { gap: 14, tiles: false, dotGap: 14 }
      : zoom <= 15
        ? { gap: 8, tiles: true, dotGap: 8 }
        : { gap: 4, tiles: true, dotGap: 0 };

export interface PinLayout {
  /** The sport and the name. */
  labels: ListedVenue[];
  /** Only the sport. */
  tiles: ListedVenue[];
  /** A small dot: there is something here, come closer. */
  dots: ListedVenue[];
}

export const LABEL_H = 32;
export const TILE = 32;
/** The little point under a label or a tile that touches the exact spot. */
export const TAIL = 6;

type Box = [left: number, top: number, right: number, bottom: number];
const above = (x: number, y: number, w: number, h: number): Box => [x - w / 2, y - TAIL - h, x + w / 2, y];
const meet = (a: Box, b: Box, gap: number) => a[0] < b[2] + gap && a[2] > b[0] - gap && a[1] < b[3] + gap && a[3] > b[1] - gap;

/**
 * What each place looks like at this zoom, like the names on a paper map: the places we know most
 * about get a label first, and no two labels touch. It looks at all places, not just the visible
 * ones, so panning never changes anything.
 */
export function layoutPins(
  venues: ListedVenue[],
  project: (v: ListedVenue) => { x: number; y: number },
  labelWidth: (v: ListedVenue) => number,
  { gap, tiles: allowTiles, dotGap }: Density,
): PinLayout {
  const out: PinLayout = { labels: [], tiles: [], dots: [] };
  const taken: Box[] = [];
  const free = (b: Box) => !taken.some((t) => meet(t, b, gap));
  const ranked = venues.map((v) => ({ v, r: richness(v), ...project(v) })).sort((a, b) => b.r - a.r || (a.v.id < b.v.id ? -1 : 1));

  const unnamed: typeof ranked = [];
  for (const p of ranked) {
    // "Football pitch" three hundred times would say nothing: names are for places that have one.
    const box = hasOwnName(p.v) || p.v.verifiedAt ? above(p.x, p.y, labelWidth(p.v), LABEL_H) : undefined;
    if (!box || !free(box)) {
      unnamed.push(p);
      continue;
    }
    taken.push(box);
    out.labels.push(p.v);
  }
  const rest: typeof ranked = [];
  for (const p of unnamed) {
    const box = above(p.x, p.y, TILE, TILE);
    if (!allowTiles || !free(box)) {
      rest.push(p);
      continue;
    }
    taken.push(box);
    out.tiles.push(p.v);
  }
  const dots: { x: number; y: number }[] = [];
  for (const p of rest) {
    const spot: Box = [p.x, p.y, p.x, p.y];
    // Under a label a dot would only look like dirt at its edge; close up nothing may be missing.
    if (dotGap && (taken.some((t) => meet(t, spot, 5)) || dots.some((d) => Math.hypot(d.x - p.x, d.y - p.y) < dotGap))) continue;
    dots.push(p);
    out.dots.push(p.v);
  }
  return out;
}
