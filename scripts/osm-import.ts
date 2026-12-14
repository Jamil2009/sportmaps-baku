/**
 * Imports the starting data from OpenStreetMap (ODbL — attribution is shown in the app):
 *   public/data/districts.json — Baku's 12 district boundaries, simplified
 *   public/data/metro.json     — metro stations
 *   public/data/osm-venues.json — sports venues, marked "not verified"
 *
 * Run: npm run osm. Re-running replaces these three files; venues you edited or verified live
 * in venues.json and override the imported ones, so nothing of yours is lost.
 */
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { DISTRICTS } from '../src/core/catalog';
import { findDistrict, simplify } from '../src/core/geo';
import { normalizePhone } from '../src/core/phone';
import type { DistrictShape, FeatureId, MetroStation, SportId, Venue, VenueKind } from '../src/core/types';

const OUT = path.resolve(import.meta.dirname, '../public/data');
const MIRRORS = [
  'https://overpass-api.de/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
];
const BAKU = 'area["ISO3166-2"="AZ-BA"]->.a;';

interface OsmElement {
  type: 'node' | 'way' | 'relation';
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
  members?: { type: string; role: string; geometry?: { lat: number; lon: number }[] }[];
}

async function overpass(query: string): Promise<OsmElement[]> {
  for (let attempt = 0; attempt < 4; attempt++) {
    for (const url of MIRRORS) {
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'sportmaps-baku-import/0.1' },
          body: 'data=' + encodeURIComponent(query),
        });
        const text = await res.text();
        if (res.ok && text.trimStart().startsWith('{')) return (JSON.parse(text) as { elements: OsmElement[] }).elements;
        console.warn(`  ${url}: ${res.status}, retrying`);
      } catch (e) {
        console.warn(`  ${url}: ${String(e)}`);
      }
    }
    await new Promise((r) => setTimeout(r, 5000 * (attempt + 1)));
  }
  throw new Error('All Overpass servers failed');
}

const key = (p: { lat: number; lon: number }) => `${p.lat},${p.lon}`;

/** Joins a relation's outer ways into closed rings. */
function stitch(ways: { lat: number; lon: number }[][]): [number, number][][] {
  const pool = ways.filter((w) => w.length > 1).map((w) => [...w]);
  const rings: [number, number][][] = [];
  while (pool.length) {
    const ring = pool.shift()!;
    let grew = true;
    while (key(ring[0]!) !== key(ring[ring.length - 1]!) && grew) {
      grew = false;
      const end = key(ring[ring.length - 1]!);
      for (let i = 0; i < pool.length; i++) {
        const w = pool[i]!;
        if (key(w[0]!) === end) ring.push(...w.slice(1));
        else if (key(w[w.length - 1]!) === end) ring.push(...w.reverse().slice(1));
        else continue;
        pool.splice(i, 1);
        grew = true;
        break;
      }
    }
    if (ring.length > 3) rings.push(ring.map((p) => [p.lat, p.lon]));
  }
  return rings;
}

const round = (n: number) => Math.round(n * 1e5) / 1e5;

async function districts(): Promise<DistrictShape[]> {
  console.log('Districts…');
  const ids = DISTRICTS.map((d) => d.osm).join(',');
  const els = await overpass(`[out:json][timeout:120];relation(id:${ids});out geom;`);
  return DISTRICTS.map((d) => {
    const rel = els.find((e) => e.type === 'relation' && e.id === d.osm);
    if (!rel) throw new Error(`District ${d.id} missing`);
    const outer = (rel.members ?? []).filter((m) => m.type === 'way' && m.role !== 'inner' && m.geometry);
    const rings = stitch(outer.map((m) => m.geometry!)).map((r) =>
      simplify(r, 0.0004).map(([a, b]) => [round(a), round(b)] as [number, number]),
    );
    console.log(`  ${d.id}: ${rings.length} ring(s), ${rings.reduce((n, r) => n + r.length, 0)} points`);
    return { id: d.id, rings };
  });
}

async function metro(): Promise<MetroStation[]> {
  console.log('Metro…');
  const els = await overpass(
    `[out:json][timeout:60];${BAKU}(node["railway"="station"]["station"="subway"](area.a);node["public_transport"="station"]["subway"="yes"](area.a););out;`,
  );
  const seen = new Set<string>();
  const out: MetroStation[] = [];
  for (const e of els) {
    const t = e.tags ?? {};
    const name = t['name'];
    // Skip stations under construction or planned (e.g. "Y14"), and depots.
    if (!name || /^Y\d+$|depo/i.test(name)) continue;
    if (Object.keys(t).some((k) => /^(construction|proposed|planned|disused|abandoned)/.test(k))) continue;
    if (t['railway'] === 'construction' || t['public_transport'] === 'construction') continue;
    if (seen.has(name) || e.lat === undefined || e.lon === undefined) continue;
    seen.add(name);
    out.push({
      name,
      ...(t['name:ru'] ? { ru: t['name:ru'] } : {}),
      ...(t['name:en'] ? { en: t['name:en'] } : {}),
      lat: round(e.lat),
      lng: round(e.lon),
    });
  }
  out.sort((a, b) => a.name.localeCompare(b.name, 'az'));
  console.log(`  ${out.length} stations`);
  return out;
}

const SPORT_TAGS: Record<string, SportId> = {
  soccer: 'football', football: 'football', futsal: 'football', basketball: 'basketball',
  volleyball: 'volleyball', beachvolleyball: 'volleyball', beach_volleyball: 'volleyball',
  tennis: 'tennis', table_tennis: 'table_tennis', boxing: 'boxing', kickboxing: 'kickboxing',
  mma: 'mma', wrestling: 'wrestling', judo: 'judo', sambo: 'sambo', taekwondo: 'taekwondo',
  karate: 'karate', martial_arts: 'martial_arts', fitness: 'gym', gym: 'gym', crossfit: 'gym',
  swimming: 'swimming', gymnastics: 'gymnastics', athletics: 'athletics', running: 'athletics',
  handball: 'handball', chess: 'chess',
};
/** Shops and salons that OSM mappers tagged with a sport by mistake. */
const SKIP_NAMES = /salon|салон|bərbər|barber|market|mağaza|kafe|restoran|pub\b|şadlıq/i;
const SKIP_SPORTS = /^(motor|karting|billiards|horse_racing|shooting|motocross|equestrian|10pin|bowling|paintball)$/;

function toVenue(e: OsmElement, shapes: DistrictShape[], now: string): Venue | undefined {
  const t = e.tags ?? {};
  const lat = e.lat ?? e.center?.lat;
  const lng = e.lon ?? e.center?.lon;
  if (lat === undefined || lng === undefined) return undefined;
  if (t['access'] === 'private' || t['disused'] === 'yes') return undefined;
  const raw = (t['sport'] ?? '').toLowerCase().split(/[;,]/).map((s) => s.trim()).filter(Boolean);
  if (raw.length && raw.every((s) => SKIP_SPORTS.test(s))) return undefined;
  if (SKIP_NAMES.test(t["name"] ?? "")) return undefined;
  const sports = [...new Set(raw.map((s) => SPORT_TAGS[s] ?? 'other'))] as SportId[];
  if (!sports.length) sports.push(t['leisure'] === 'fitness_centre' ? 'gym' : t['leisure'] === 'stadium' ? 'football' : 'other');

  const leisure = t['leisure'];
  const kind: VenueKind =
    leisure === 'stadium' ? 'stadium'
    : leisure === 'pitch' || leisure === 'track' ? (t['indoor'] === 'yes' || t['covered'] === 'yes' ? 'indoor' : 'outdoor')
    : t['club'] === 'sport' ? 'club'
    : 'indoor';

  const features: FeatureId[] = [];
  if (t['lit'] === 'yes') features.push('lights');
  const phoneRaw = t['phone'] ?? t['contact:phone'];
  const phone = phoneRaw ? normalizePhone(phoneRaw.split(/[;,]/)[0]!) : undefined;
  const ig = (t['contact:instagram'] ?? '').trim().replace(/^.*instagram\.com\//i, '').replace(/^@/, '').replace(/[/?@].*$/, '');
  const street = [t['addr:street'], t['addr:housenumber']].filter(Boolean).join(' ');
  const district = findDistrict(lat, lng, shapes);
  const website = t['website'] ?? t['contact:website'];

  const v: Venue = {
    id: `osm-${e.type[0]}${e.id}`,
    name: t['name:az'] ?? t['name'] ?? '',
    sports,
    kind,
    lat: round(lat),
    lng: round(lng),
    photos: [],
    features,
    source: 'osm',
    osmId: `${e.type}/${e.id}`,
    createdAt: now,
    updatedAt: now,
    ...(district ? { district } : {}),
    ...(street ? { address: street } : {}),
    ...(phone ? { phone } : {}),
    ...(ig ? { instagram: ig } : {}),
    ...(website ? { website } : {}),
    ...(t['opening_hours'] ? { hours: t['opening_hours'] } : {}),
    ...(t['surface'] ? { surface: t['surface'] } : {}),
    ...(t['fee'] === 'no' ? { free: true } : {}),
  };
  return v;
}

async function venues(shapes: DistrictShape[]): Promise<Venue[]> {
  console.log('Venues…');
  const els = await overpass(
    `[out:json][timeout:180];${BAKU}(nwr["leisure"~"^(pitch|sports_centre|stadium|fitness_centre|sports_hall|track)$"](area.a);nwr["sport"]["leisure"!~"."](area.a);nwr["club"="sport"](area.a););out center tags;`,
  );
  const now = new Date().toISOString();
  const all = els.map((e) => toVenue(e, shapes, now)).filter((v): v is Venue => !!v);
  // Only venues inside Baku's districts (the area query also catches a few border cases).
  const inside = all.filter((v) => v.district);
  // A stadium's pitch and the stadium itself are two OSM objects at the same spot: keep one.
  const kept: Venue[] = [];
  // Named first, then by OSM id, so the same object wins every run (edits and hides keep working).
  for (const v of inside.sort((a, b) => Number(!!b.name) - Number(!!a.name) || a.id.localeCompare(b.id))) {
    const twin = kept.find(
      (k) => Math.abs(k.lat - v.lat) < 0.0004 && Math.abs(k.lng - v.lng) < 0.0005 && (!v.name || k.name === v.name),
    );
    if (twin) {
      for (const s of v.sports) if (!twin.sports.includes(s)) twin.sports.push(s);
      twin.sports = twin.sports.filter((s) => s !== 'other' || twin.sports.length === 1);
      continue;
    }
    kept.push(v);
  }
  console.log(`  ${els.length} objects → ${kept.length} venues (${kept.filter((v) => v.name).length} named)`);
  return kept;
}

const shapes = await districts();
await writeFile(path.join(OUT, 'districts.json'), JSON.stringify(shapes) + '\n');
await writeFile(path.join(OUT, 'metro.json'), JSON.stringify(await metro(), null, 1) + '\n');
const list = await venues(shapes);
await writeFile(
  path.join(OUT, 'osm-venues.json'),
  JSON.stringify({ generatedAt: new Date().toISOString(), license: 'ODbL, © OpenStreetMap contributors', venues: list }) + '\n',
);
console.log('Done.');
