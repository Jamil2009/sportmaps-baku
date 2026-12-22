import { describe, expect, it } from 'vitest';
import { activeCount, applyFilters, EMPTY_FILTERS, filtersFromLink } from './filters';
import { bakuNow, hoursTable } from './hours';
import type { ListedVenue } from './types';

const v = (p: Partial<ListedVenue>) => ({ id: 'x', name: '', sports: ['football'], lat: 40.4, lng: 49.85, photos: [], haystack: '', ...p }) as unknown as ListedVenue;

describe('filters', () => {
  it('reads a link and ignores unknown values', () => {
    const f = filtersFromLink('?lang=en&sport=boxing,nope&district=yasamal');
    expect(f.sports).toEqual(['boxing']);
    expect(f.district).toBe('yasamal');
    expect(activeCount(f)).toBe(2);
    expect(filtersFromLink('?district=toString&sport=constructor')).toEqual(EMPTY_FILTERS);
  });
  it('narrows by sport, name and radius', () => {
    const all = [v({ id: 'a', name: 'Palms Sports Arena' }), v({ id: 'b' }), v({ id: 'c', sports: ['boxing'], lat: 40.6 })];
    const ids = (p: object) => applyFilters(all, { ...EMPTY_FILTERS, ...p }, { lat: 40.4, lng: 49.85 }).map((x) => x.id);
    expect(ids({ sports: ['football'] })).toEqual(['a', 'b']);
    expect(ids({ named: true })).toEqual(['a']);
    expect(ids({ radius: 1 })).toEqual(['a', 'b']);
  });
});

it('puts the chosen sport first', () => {
  const [x] = applyFilters([v({ sports: ['football', 'gym', 'swimming'] })], { ...EMPTY_FILTERS, sports: ['swimming'] });
  expect(x!.sports).toEqual(['swimming', 'football', 'gym']);
});

describe('hours for reading', () => {
  it('groups days', () => {
    expect(hoursTable('Mo-Su 07:00-22:00')).toEqual([[[1, 2, 3, 4, 5, 6, 7], '07:00–22:00']]);
    expect(hoursTable('Mo-Sa 08:00-21:30; Su 10:00-17:30')).toEqual([[[1, 2, 3, 4, 5, 6], '08:00–21:30'], [[7], '10:00–17:30']]);
    expect(hoursTable('24/7')).toEqual([[[1, 2, 3, 4, 5, 6, 7], '24/7']]);
    expect(hoursTable('Mo-Fr 09:00-18:00')?.[1]).toEqual([[6, 7], '']);
  });
  it('leaves anything more complicated as written', () => {
    expect(hoursTable('Mo-Fr 09:00-18:00 by appointment')).toBeUndefined();
    expect(hoursTable('PH off; Mo-Fr 09:00-18:00')).toBeUndefined();
  });
  it('uses the clock in Baku', () => {
    expect(bakuNow(new Date('2026-12-22T21:30:00Z')).getHours()).toBe(1);
    expect(bakuNow(new Date('2026-12-22T21:30:00Z')).getDate()).toBe(23);
  });
});
