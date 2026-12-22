import { describe, expect, it } from 'vitest';
import { layoutPins } from './pinLayout';
import type { ListedVenue } from './types';

const v = (id: string, lng: number, p: Partial<ListedVenue> = {}) => ({ id, name: 'Palms Arena', sports: ['football'], lat: 0, lng, photos: [], ...p }) as unknown as ListedVenue;
const flat = (x: ListedVenue) => ({ x: x.lng, y: x.lat });
const ids = (l: ListedVenue[]) => l.map((x) => x.id).sort();

describe('pin layout', () => {
  it('gives the icon to the place we know more about', () => {
    const r = layoutPins([v('poor', 0), v('rich', 30, { phone: '+994' })], flat, 40);
    expect([ids(r.icons), ids(r.dots)]).toEqual([['rich'], ['poor']]);
  });
  it('keeps icons at least the gap apart, across cell borders too', () => {
    const all = Array.from({ length: 200 }, (_, i) => v(`p${i}`, (i * 37) % 900, { lat: (i * 61) % 700 }));
    const { icons, dots } = layoutPins(all, flat, 44);
    for (const a of icons) for (const b of icons) if (a !== b) expect(Math.hypot(a.lng - b.lng, a.lat - b.lat)).toBeGreaterThanOrEqual(44);
    expect(icons.length + dots.length).toBeLessThanOrEqual(200);
  });
  it('shows every place close up, even two on one spot', () => {
    const r = layoutPins([v('a', 0), v('b', 0), v('c', 1, { name: '', sports: ['other'] })], flat, 0);
    expect([ids(r.icons), ids(r.dots)]).toEqual([['a', 'b'], ['c']]);
  });
});
