import type { DistrictId, DistrictShape, MetroStation } from './types';

export const BAKU_CENTER: [number, number] = [40.4093, 49.8671];

/** Generous box around Baku and Absheron, used to validate coordinates. */
export const inBaku = (lat: number, lng: number) =>
  lat > 39.9 && lat < 40.75 && lng > 49.3 && lng < 50.7;

/** Great-circle distance in metres. */
export function distance(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const R = 6371000;
  const rad = Math.PI / 180;
  const dLat = (bLat - aLat) * rad;
  const dLng = (bLng - aLng) * rad;
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Ray casting; ring is [lat, lng] pairs. */
export function inRing(lat: number, lng: number, ring: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [yi, xi] = ring[i]!;
    const [yj, xj] = ring[j]!;
    if (yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function findDistrict(lat: number, lng: number, shapes: DistrictShape[]): DistrictId | undefined {
  return shapes.find((s) => s.rings.some((r) => inRing(lat, lng, r)))?.id;
}

export function nearestMetro(
  lat: number,
  lng: number,
  stations: MetroStation[],
  maxMetres = 3000,
): { station: MetroStation; metres: number } | undefined {
  let best: { station: MetroStation; metres: number } | undefined;
  for (const station of stations) {
    const metres = distance(lat, lng, station.lat, station.lng);
    if (metres <= maxMetres && (!best || metres < best.metres)) best = { station, metres };
  }
  return best;
}

/** 340 → "350 m", 1840 → "1.8 km" (unit words are added by the caller). */
export function roundDistance(metres: number): { value: string; unit: 'm' | 'km' } {
  if (metres < 1000) return { value: String(Math.max(50, Math.round(metres / 50) * 50)), unit: 'm' };
  return { value: (metres / 1000).toFixed(metres < 10000 ? 1 : 0), unit: 'km' };
}

/** Douglas–Peucker on [lat, lng] pairs; tolerance in degrees. */
export function simplify(points: [number, number][], tolerance: number): [number, number][] {
  if (points.length < 3) return points;
  const sqTol = tolerance * tolerance;
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const stack: [number, number][] = [[0, points.length - 1]];
  while (stack.length) {
    const [first, last] = stack.pop()!;
    const [ay, ax] = points[first]!;
    const [by, bx] = points[last]!;
    let maxSq = 0;
    let index = 0;
    for (let i = first + 1; i < last; i++) {
      const [py, px] = points[i]!;
      let dx = bx - ax;
      let dy = by - ay;
      let x = ax;
      let y = ay;
      if (dx !== 0 || dy !== 0) {
        const t = ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy);
        if (t > 1) {
          x = bx;
          y = by;
        } else if (t > 0) {
          x += dx * t;
          y += dy * t;
        }
      }
      dx = px - x;
      dy = py - y;
      const sq = dx * dx + dy * dy;
      if (sq > maxSq) {
        maxSq = sq;
        index = i;
      }
    }
    if (maxSq > sqTol) {
      keep[index] = 1;
      stack.push([first, index], [index, last]);
    }
  }
  return points.filter((_, i) => keep[i]);
}
