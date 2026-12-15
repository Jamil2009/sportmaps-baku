/**
 * Adds a list of places (from research, from messages, from a club's site) to
 * public/data/venues.json:
 *
 *   npx tsx scripts/add-venues.ts data/import/<file>.json [--dry]
 *
 * Each place gets a point from its address via OpenStreetMap's Nominatim, but only when the
 * address is found to the house, or the place itself is found by name: a pin in the wrong spot
 * is worse than none, so the rest are listed as "not placed". A place that is already on the map
 * (nearby, similar name) is merged into it instead of being added twice. New places are marked
 * "from the internet" (not checked in person) and keep a link to their source.
 */
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { findDistrict, distance, inBaku } from '../src/core/geo';
import { normalizePhone } from '../src/core/phone';
import { fold } from '../src/core/search';
import type { DistrictShape, SportId, Venue, VenueKind } from '../src/core/types';
import { cleanVenues, safeUrl } from '../src/core/validate';

interface Entry {
  name: string;
  sports: SportId[];
  kind: VenueKind;
  address?: string;
  landmark?: string;
  website?: string;
  instagram?: string;
  phone?: string;
  hours?: string;
  source?: string;
  /** The Google Maps link the owner shared. */
  mapsUrl?: string;
  /** Known coordinates (skip the lookup). */
  lat?: number;
  lng?: number;
  /** Better words to find the place itself by name ("Baku Crystal Hall"). */
  search?: string;
  /** Same building as another entry in the list. */
  sameAs?: string;
}

const DATA = path.resolve(import.meta.dirname, '../public/data');
const UA = 'sportmaps-baku-import/0.1 (+https://github.com/Jamil2009/sportmaps-baku)';
const GENERIC = new Set(
  'idman klubu klub club kompleksi kompleks stadionu stadion stadium arena fitness fitnes gym zali zalı boks boxing karate team merkezi mərkəzi olimpiya sarayi sarayı mekteb məktəbi nomreli nömrəli adina adına baki bakı baku sport spor'.split(' ').map(fold),
);

let last = 0;
async function nominatim(q: string): Promise<{ lat: number; lng: number; precise: boolean; poi: boolean; label: string; name: string }[]> {
  const wait = last + 1200 - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  last = Date.now();
  const params = new URLSearchParams({ q, format: 'jsonv2', addressdetails: '1', countrycodes: 'az', limit: '5', viewbox: '49.55,40.7,50.6,40.0', bounded: '1' });
  const res = await fetch(`https://nominatim.openstreetmap.org/search?${params}`, { headers: { 'User-Agent': UA } });
  if (!res.ok) return [];
  const list = (await res.json()) as { lat: string; lon: string; category: string; type: string; name?: string; display_name: string; address?: Record<string, string> }[];
  return list.map((r) => ({
    lat: Number(r.lat),
    lng: Number(r.lon),
    precise: !!r.address?.['house_number'],
    poi: ['leisure', 'amenity', 'building', 'sport', 'tourism', 'club'].includes(r.category) && r.type !== 'residential',
    label: r.display_name,
    name: r.name ?? '',
  }));
}

/** Words that tell two names of one place apart from generic ones ("idman klubu"). */
const keyWords = (name: string) => fold(name).split(' ').filter((w) => w.length >= 3 && !GENERIC.has(w) && !/^\d+$/.test(w));
const sameName = (a: string, b: string) => {
  const ka = keyWords(a);
  const kb = new Set(keyWords(b));
  return ka.length > 0 && ka.some((w) => kb.has(w));
};

const file = process.argv[2];
if (!file) throw new Error('usage: tsx scripts/add-venues.ts <list.json> [--dry]');
const dry = process.argv.includes('--dry');
const entries = JSON.parse(await readFile(file, 'utf8')) as Entry[];
const shapes = JSON.parse(await readFile(path.join(DATA, 'districts.json'), 'utf8')) as DistrictShape[];
const publishedFile = JSON.parse(await readFile(path.join(DATA, 'venues.json'), 'utf8')) as { venues: unknown[] };
const published = cleanVenues(publishedFile.venues);
const osm = cleanVenues((JSON.parse(await readFile(path.join(DATA, 'osm-venues.json'), 'utf8')) as { venues: unknown[] }).venues);

const byId = new Map(published.map((v) => [v.id, v]));
const all = () => [...osm.filter((v) => !byId.has(v.id)), ...byId.values()].filter((v) => !v.deleted);
const now = new Date().toISOString();
const report = { added: [] as string[], merged: [] as string[], notPlaced: [] as string[] };
const placedByName = new Map<string, { lat: number; lng: number }>();

for (const e of entries) {
  let point: { lat: number; lng: number } | undefined;
  let how = '';
  if (e.lat !== undefined && e.lng !== undefined) [point, how] = [{ lat: e.lat, lng: e.lng }, 'given'];
  else if (e.sameAs && placedByName.has(e.sameAs)) {
    const p = placedByName.get(e.sameAs)!;
    [point, how] = [{ lat: p.lat + 0.00012, lng: p.lng + 0.00012 }, `same building as ${e.sameAs}`];
  } else {
    // 1) The address, if it has a house number. 2) The place itself by name.
    if (e.address && /\d/.test(e.address.replace(/^\d+-c[iıuü]\s/, ''))) {
      const hit = (await nominatim(`${e.address}, Bakı`)).find((r) => r.precise && inBaku(r.lat, r.lng));
      if (hit) [point, how] = [hit, `address: ${hit.label}`];
    }
    if (!point) {
      // Only if the found object really has this name (not just any arena nearby).
      const hit = (await nominatim(`${e.search ?? e.name}, Bakı`)).find(
        (r) => r.poi && inBaku(r.lat, r.lng) && (sameName(r.name, e.name) || (!!e.search && sameName(r.name, e.search))),
      );
      if (hit) [point, how] = [hit, `by name: ${hit.label}`];
    }
  }
  if (!point || !findDistrict(point.lat, point.lng, shapes)) {
    report.notPlaced.push(`${e.name} — ${e.address ?? ''}`);
    continue;
  }
  placedByName.set(e.name, point);

  const phone = e.phone ? normalizePhone(e.phone) : undefined;
  const website = safeUrl(e.website);
  const sourceUrl = safeUrl(e.source);
  const twin = all()
    .map((v) => ({ v, d: distance(point.lat, point.lng, v.lat, v.lng) }))
    .filter((x) => x.d < 150 && x.v.name && sameName(x.v.name, e.name))
    .sort((a, b) => a.d - b.d)[0];
  if (twin) {
    const v = twin.v;
    const sports = [...new Set([...v.sports, ...e.sports])];
    const merged: Venue = {
      ...v,
      sports: sports.length > 1 ? sports.filter((s) => s !== 'other') : sports,
      updatedAt: now,
      ...(!v.address && e.address ? { address: e.address } : {}),
      ...(!v.landmark && e.landmark ? { landmark: e.landmark } : {}),
      ...(!v.phone && phone ? { phone } : {}),
      ...(!v.hours && e.hours ? { hours: e.hours } : {}),
      ...(!v.website && website ? { website } : {}),
      ...(!v.instagram && e.instagram ? { instagram: e.instagram } : {}),
      ...(!v.sourceUrl && sourceUrl ? { sourceUrl } : {}),
      ...(!v.mapsUrl && e.mapsUrl ? { mapsUrl: e.mapsUrl } : {}),
    };
    byId.set(v.id, merged);
    report.merged.push(`${e.name} → ${v.name} (${Math.round(twin.d)} m)`);
    continue;
  }
  const district = findDistrict(point.lat, point.lng, shapes);
  const v: Venue = {
    id: `v_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`,
    name: e.name,
    sports: e.sports,
    kind: e.kind,
    lat: Math.round(point.lat * 1e6) / 1e6,
    lng: Math.round(point.lng * 1e6) / 1e6,
    photos: [],
    features: [],
    source: 'internet',
    createdAt: now,
    updatedAt: now,
    ...(district ? { district } : {}),
    ...(e.address ? { address: e.address } : {}),
    ...(e.landmark ? { landmark: e.landmark } : {}),
    ...(phone ? { phone } : {}),
    ...(e.hours ? { hours: e.hours } : {}),
    ...(website ? { website } : {}),
    ...(e.instagram ? { instagram: e.instagram } : {}),
    ...(sourceUrl ? { sourceUrl } : {}),
    ...(e.mapsUrl ? { mapsUrl: e.mapsUrl } : {}),
  };
  byId.set(v.id, v);
  report.added.push(`${e.name} (${how})`);
}

console.log(`\nAdded ${report.added.length}:\n  ${report.added.join('\n  ')}`);
console.log(`\nMerged into existing ${report.merged.length}:\n  ${report.merged.join('\n  ')}`);
if (!dry && report.notPlaced.length) {
  const left = entries.filter((e) => report.notPlaced.some((n) => n.startsWith(`${e.name} — `)));
  const out = file.replace(/\.json$/, '.not-placed.json');
  await writeFile(out, JSON.stringify(left, null, 1) + '\n');
  console.log(`\nSaved the places without an exact point to ${out}`);
}
console.log(`\nNot placed (address not exact) ${report.notPlaced.length}:\n  ${report.notPlaced.join('\n  ')}`);
if (!dry) {
  const venues = [...byId.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  await writeFile(path.join(DATA, 'venues.json'), JSON.stringify({ generatedAt: now, venues }, null, 1) + '\n');
  console.log(`\nWrote ${venues.length} venues to public/data/venues.json`);
}
