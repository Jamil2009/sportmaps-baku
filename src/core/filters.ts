import { DISTRICT_BY_ID, SPORT_BY_ID } from './catalog';
import { isFavorite } from './favorites';
import { distance } from './geo';
import { bakuNow, openStatus } from './hours';
import { hasOwnName } from './naming';
import { fitsPrice } from './price';
import { hasTrainingToday, isForKids } from './schedule';
import { matchesWords, queryWords } from './search';
import type { DistrictId, ListedVenue, SportId, VenueKind } from './types';

export interface Filters {
  q: string;
  sports: SportId[];
  district: DistrictId | '';
  kind: VenueKind | '';
  verified: boolean;
  /** 0 any · -1 free only · 1..3 up to that price level. */
  price: number;
  today: boolean;
  kids: boolean;
  openNow: boolean;
  favorites: boolean;
  /** Only places with a name of their own (hides "Sports ground" and the like). */
  named: boolean;
  /** km around the chosen point; 0 = any. */
  radius: number;
}

export const EMPTY_FILTERS: Filters = { q: '', sports: [], district: '', kind: '', verified: false, price: 0, today: false, kids: false, openNow: false, favorites: false, named: false, radius: 0 };

export function applyFilters(venues: ListedVenue[], f: Filters, near?: { lat: number; lng: number }): ListedVenue[] {
  const now = bakuNow();
  const words = queryWords(f.q);
  const found = venues.filter(
    (v) =>
      (!f.sports.length || v.sports.some((s) => f.sports.includes(s))) &&
      (!f.district || v.district === f.district) &&
      (!f.kind || v.kind === f.kind) &&
      (!f.verified || !!v.verifiedAt) &&
      fitsPrice(v, f.price) &&
      (!f.today || hasTrainingToday(v, now)) &&
      (!f.kids || isForKids(v)) &&
      (!f.openNow || openStatus(v.hours, now)?.open === true) &&
      (!f.favorites || isFavorite(v.id)) &&
      (!f.named || hasOwnName(v)) &&
      (!words.length || matchesWords(v.haystack, words)) &&
      (!f.radius || !near || distance(near.lat, near.lng, v.lat, v.lng) <= f.radius * 1000),
  );
  if (!f.sports.length) return found;
  // Asked for swimming: a pool in a football centre shows up as a pool, on the map and in the list.
  const wanted = (s: SportId) => f.sports.includes(s);
  return found.map((v) => (wanted(v.sports[0]!) ? v : { ...v, sports: [...v.sports.filter(wanted), ...v.sports.filter((s) => !wanted(s))] }));
}

/** How many filters are on (not counting the search text). */
export const activeCount = (f: Filters) =>
  f.sports.length + [f.district, f.kind, f.verified, f.price, f.today, f.kids, f.openNow, f.favorites, f.named, f.radius].filter(Boolean).length;

/** "?sport=boxing&district=yasamal" in a link opens the app already filtered. */
export function filtersFromLink(search: string): Filters {
  const p = new URLSearchParams(search);
  const sports = (p.get('sport') ?? '').split(',').filter((s): s is SportId => Object.hasOwn(SPORT_BY_ID, s));
  const district = p.get('district') ?? '';
  return { ...EMPTY_FILTERS, sports, district: Object.hasOwn(DISTRICT_BY_ID, district) ? (district as DistrictId) : '' };
}
