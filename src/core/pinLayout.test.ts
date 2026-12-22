import { describe, expect, it } from 'vitest';
import { densityAt, LABEL_H, layoutPins, TAIL } from './pinLayout';
import type { ListedVenue } from './types';

const v = (id: string, lng: number, p: Partial<ListedVenue> = {}) => ({ id, name: 'Palms Arena', sports: ['football'], lat: 0, lng, photos: [], ...p }) as unknown as ListedVenue;
const flat = (x: ListedVenue) => ({ x: x.lng, y: x.lat });
const ids = (l: ListedVenue[]) => l.map((x) => x.id).sort();
const wide = () => 120;
const CITY = densityAt(12);
const STREET = densityAt(17);

describe('pin layout', () => {
  it('gives the label to the place we know more about', () => {
    const r = layoutPins([v('poor', 0), v('rich', 90, { phone: '+994' })], flat, wide, CITY);
    expect([ids(r.labels), ids(r.dots)]).toEqual([['rich'], ['poor']]);
  });
  it('never lets two labels touch', () => {
    const all = Array.from({ length: 200 }, (_, i) => v(`p${i}`, (i * 37) % 900, { lat: (i * 61) % 700 }));
    const { labels, tiles, dots } = layoutPins(all, flat, wide, CITY);
    for (const a of labels) for (const b of labels) if (a !== b) expect(Math.abs(a.lng - b.lng) >= 120 + CITY.gap || Math.abs(a.lat - b.lat) >= LABEL_H + TAIL + CITY.gap).toBe(true);
    expect(labels.length).toBeGreaterThan(5);
    expect(labels.length + tiles.length + dots.length).toBeLessThanOrEqual(200);
  });
  it('shows a nameless pitch as its sport only close up', () => {
    const pitch = [v('x', 0, { name: 'Futbol' })];
    expect(ids(layoutPins(pitch, flat, wide, CITY).dots)).toEqual(['x']);
    expect(ids(layoutPins(pitch, flat, wide, STREET).tiles)).toEqual(['x']);
  });
  it('loses no place close up, even several on one spot', () => {
    const r = layoutPins([v('a', 0), v('b', 0), v('c', 1, { name: '', sports: ['other'] })], flat, wide, STREET);
    expect(ids([...r.labels, ...r.tiles, ...r.dots])).toEqual(['a', 'b', 'c']);
  });
});
