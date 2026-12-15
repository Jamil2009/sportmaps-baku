import { DISTRICT_BY_ID, SPORT_BY_ID } from './catalog';
import { nearestMetro } from './geo';
import { fold } from './search';
import { cleanCoaches, cleanVenues } from './validate';
import { fetchOnlineVenues } from './online';
import type { Coach, DistrictShape, Lang, ListedCoach, ListedVenue, MetroStation, Venue, VenueStatus } from './types';

export interface DataSet {
  osm: Venue[];
  published: Venue[];
  /** Published online (approved suggestions, places published from the phone). */
  online: Venue[];
  coaches: Coach[];
  districts: DistrictShape[];
  metro: MetroStation[];
}

async function getJson<T>(file: string, fallback: T): Promise<T> {
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}data/${file}`, { cache: 'no-cache' });
    if (!res.ok) return fallback;
    return (await res.json()) as T;
  } catch {
    return fallback;
  }
}

export async function loadDataSet(): Promise<DataSet> {
  const [osm, published, coaches, districts, metro, online] = await Promise.all([
    getJson<{ venues: unknown }>('osm-venues.json', { venues: [] }),
    getJson<{ venues: unknown }>('venues.json', { venues: [] }),
    getJson<{ coaches: unknown }>('coaches.json', { coaches: [] }),
    getJson<DistrictShape[]>('districts.json', []),
    getJson<MetroStation[]>('metro.json', []),
    fetchOnlineVenues(),
  ]);
  return {
    osm: cleanVenues(osm.venues),
    published: cleanVenues(published.venues),
    online,
    coaches: cleanCoaches(coaches.coaches),
    districts,
    metro,
  };
}

function haystack(v: Venue, metro: MetroStation[], coachNames: Map<string, string>): string {
  const parts = [v.name, v.address, v.landmark, v.settlement, v.description, v.instagram];
  for (const s of v.sections ?? [])
    parts.push(s.coach, s.coachId && coachNames.get(s.coachId), s.note, ...s.sessions.map((x) => x.group));
  if (v.district) parts.push(...Object.values(DISTRICT_BY_ID[v.district].names));
  for (const s of v.sports) parts.push(...Object.values(SPORT_BY_ID[s].names));
  const m = nearestMetro(v.lat, v.lng, metro, 1500);
  if (m) parts.push(m.station.name, m.station.ru, m.station.en);
  return fold(parts.filter(Boolean).join(' '));
}

/** Imported < published < local drafts; tombstones hide a venue. */
export function mergeVenues(data: DataSet, local: Venue[], coaches: ListedCoach[] = []): ListedVenue[] {
  const coachNames = new Map(coaches.map((c) => [c.id, c.name]));
  const byId = new Map<string, { v: Venue; status: VenueStatus }>();
  for (const v of data.osm) byId.set(v.id, { v, status: 'osm' });
  for (const v of data.published) byId.set(v.id, { v, status: 'published' });
  // Online wins over the repo when both have a venue (it is the newer, edited copy).
  for (const v of data.online) {
    const prev = byId.get(v.id);
    if (!prev || prev.status === 'osm' || prev.v.updatedAt <= v.updatedAt) byId.set(v.id, { v, status: 'published' });
  }
  for (const v of local) byId.set(v.id, { v, status: 'draft' });
  const out: ListedVenue[] = [];
  for (const { v, status } of byId.values()) {
    if (v.deleted) continue;
    out.push({ ...v, status, haystack: haystack(v, data.metro, coachNames) });
  }
  return out;
}

/** "Futbol meydançası", or the name if there is one. */
export function displayName(v: Venue, lang: Lang, unnamed: string): string {
  if (v.name.trim()) return v.name;
  const sport = SPORT_BY_ID[v.sports[0] ?? 'other'];
  return v.sports[0] && v.sports[0] !== 'other' ? `${sport.names[lang]} · ${unnamed}` : unnamed;
}

/** Published coaches with this device's drafts on top; tombstones hide a coach. */
export function mergeCoaches(published: Coach[], local: Coach[]): ListedCoach[] {
  const byId = new Map<string, ListedCoach>();
  const add = (c: Coach, status: ListedCoach['status']) =>
    byId.set(c.id, {
      ...c,
      status,
      haystack: fold([c.name, c.achievements, c.bio, c.instagram, ...c.sports.flatMap((s) => Object.values(SPORT_BY_ID[s].names))].filter(Boolean).join(' ')),
    });
  for (const c of published) add(c, 'published');
  for (const c of local) add(c, 'draft');
  return [...byId.values()].filter((c) => !c.deleted).sort((a, b) => a.name.localeCompare(b.name, 'az'));
}

/** Today as YYYY-MM-DD in the device's own time zone (Baku), not UTC. */
export const today = () => localDate(new Date());

/** YYYY-MM-DD of a moment, in the device's time zone. */
export const localDate = (d: Date) => {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
