import { describe, expect, it } from 'vitest';
import { fitsPrice, isPriceStale, priceSigns } from './price';
import type { Venue } from './types';

const base = { id: 'v', name: '', sports: [], kind: 'indoor', lat: 40.4, lng: 49.8, photos: [], features: [], source: 'visit', createdAt: '', updatedAt: '' } as unknown as Venue;

describe('prices', () => {
  it('marks prices older than half a year as stale', () => {
    const now = new Date('2026-12-16T12:00:00');
    expect(isPriceStale('2026-11-01', now)).toBe(false);
    expect(isPriceStale('2026-05-01', now)).toBe(true);
    expect(isPriceStale(undefined, now)).toBe(true);
  });
  it('filters by level, free counts as cheapest', () => {
    expect(fitsPrice({ ...base, priceLevel: 2 }, 2)).toBe(true);
    expect(fitsPrice({ ...base, priceLevel: 3 }, 2)).toBe(false);
    expect(fitsPrice({ ...base, free: true }, 1)).toBe(true);
    expect(fitsPrice({ ...base }, 1)).toBe(false);
    expect(fitsPrice({ ...base, priceLevel: 1 }, -1)).toBe(false);
    expect(fitsPrice({ ...base }, 0)).toBe(true);
    expect(priceSigns(3)).toBe('₼₼₼');
  });
});
