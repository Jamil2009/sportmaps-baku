import { DISTRICT_BY_ID, FEATURES, KINDS, SPORT_BY_ID } from './catalog';
import { inBaku } from './geo';
import type { Audience, Coach, FeatureId, Section, SportId, Venue } from './types';

/**
 * Data can come from files we did not write ourselves (an old app version, a hand-edited zip,
 * OpenStreetMap): keep only known values, so one bad record can't break the map for everyone.
 */
const str = (x: unknown, max = 2000) => (typeof x === 'string' && x.trim() ? x.trim().slice(0, max) : undefined);
/** p_ = photo in the repo or on this device, r_ = published online (Supabase storage). */
const PHOTO_ID = /^[pr]_[a-z0-9]+$/;
const ENTRY_ID = /^[a-z0-9_-]{2,40}$/i;
const sportOk = (s: unknown): s is SportId => typeof s === 'string' && s in SPORT_BY_ID;
const AUDIENCES: Audience[] = ['kids', 'adults', 'women'];

/** Only http(s) links are kept; "www.x.az" becomes "https://www.x.az". */
export function safeUrl(x: unknown): string | undefined {
  const s = str(x, 300);
  if (!s) return undefined;
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(s) ? s : `https://${s}`);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : undefined;
  } catch {
    return undefined;
  }
}

const handle = (x: unknown) => {
  const s = str(x, 60)?.replace(/^@/, '');
  return s && /^[A-Za-z0-9._]{1,30}$/.test(s) ? s : undefined;
};
const phone = (x: unknown) => {
  const s = str(x, 20);
  return s && /^\+\d{9,15}$/.test(s) ? s : undefined;
};

function cleanSection(raw: unknown): Section | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  if (!sportOk(r['sport']) || typeof r['id'] !== 'string') return undefined;
  const sessions = (Array.isArray(r['sessions']) ? r['sessions'] : [])
    .map((x: unknown) => {
      const s = (x ?? {}) as Record<string, unknown>;
      const days = (Array.isArray(s['days']) ? s['days'] : []).filter((d): d is number => Number.isInteger(d) && d >= 1 && d <= 7);
      const start = str(s['start'], 5);
      if (!days.length || !start || !/^\d{1,2}:\d{2}$/.test(start)) return undefined;
      const end = str(s['end'], 5);
      const group = str(s['group'], 80);
      return { days, start, ...(end && /^\d{1,2}:\d{2}$/.test(end) ? { end } : {}), ...(group ? { group } : {}) };
    })
    .filter((x): x is NonNullable<typeof x> => !!x);
  const out: Section = {
    id: r['id'].slice(0, 40),
    sport: r['sport'],
    audience: (Array.isArray(r['audience']) ? r['audience'] : []).filter((a): a is Audience => AUDIENCES.includes(a as Audience)),
    sessions,
  };
  for (const k of ['price', 'ages', 'coach', 'coachId', 'note'] as const) {
    const v = str(r[k], 300);
    if (v) out[k] = v;
  }
  return out;
}

export function cleanVenue(raw: unknown): Venue | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const id = r['id'];
  if (typeof id !== 'string' || !ENTRY_ID.test(id) || typeof r['updatedAt'] !== 'string') return undefined;
  if (r['deleted'] === true)
    return { ...(r as unknown as Venue), id, deleted: true, photos: [], features: [], sports: [], updatedAt: r['updatedAt'] };
  const lat = Number(r['lat']);
  const lng = Number(r['lng']);
  if (!inBaku(lat, lng)) return undefined;
  const sections = (Array.isArray(r['sections']) ? r['sections'] : []).map(cleanSection).filter((s): s is Section => !!s);
  const sports = [...new Set([...(Array.isArray(r['sports']) ? r['sports'] : []).filter(sportOk), ...sections.map((s) => s.sport)])];
  const v: Venue = {
    id,
    name: str(r['name'], 120) ?? '',
    sports: sports.length ? sports : ['other'],
    kind: KINDS.some((k) => k.id === r['kind']) ? (r['kind'] as Venue['kind']) : 'outdoor',
    lat,
    lng,
    photos: (Array.isArray(r['photos']) ? r['photos'] : []).filter((p): p is string => typeof p === 'string' && PHOTO_ID.test(p)),
    features: (Array.isArray(r['features']) ? r['features'] : []).filter((f): f is FeatureId => FEATURES.some((x) => x.id === f)),
    source: r['source'] === 'internet' || r['source'] === 'osm' || r['source'] === 'community' ? r['source'] : 'visit',
    createdAt: str(r['createdAt'], 40) ?? r['updatedAt'],
    updatedAt: r['updatedAt'],
  };
  if (typeof r['district'] === 'string' && r['district'] in DISTRICT_BY_ID) v.district = r['district'] as Venue['district'] & string;
  for (const k of ['settlement', 'address', 'landmark', 'hours', 'price', 'pitchSize', 'surface', 'description', 'osmId'] as const) {
    const s = str(r[k], k === 'description' ? 3000 : 300);
    if (s) v[k] = s;
  }
  const verifiedAt = str(r['verifiedAt'], 10);
  if (verifiedAt && /^\d{4}-\d{2}-\d{2}$/.test(verifiedAt)) v.verifiedAt = verifiedAt;
  const p = phone(r['phone']);
  const wa = phone(r['whatsapp']);
  const ig = handle(r['instagram']);
  const site = safeUrl(r['website']);
  const sourceUrl = safeUrl(r['sourceUrl']);
  if (sourceUrl) v.sourceUrl = sourceUrl;
  const mapsUrl = safeUrl(r['mapsUrl']);
  if (mapsUrl && /^https:\/\/(maps\.app\.goo\.gl|(www\.)?google\.[a-z.]+\/maps)\//.test(mapsUrl)) v.mapsUrl = mapsUrl;
  if (p) v.phone = p;
  if (wa) v.whatsapp = wa;
  if (ig) v.instagram = ig;
  if (site) v.website = site;
  if (r['free'] === true) v.free = true;
  if (r['priceLevel'] === 1 || r['priceLevel'] === 2 || r['priceLevel'] === 3) v.priceLevel = r['priceLevel'];
  const priceAt = str(r['priceCheckedAt'], 10);
  if (priceAt && /^\d{4}-\d{2}-\d{2}$/.test(priceAt)) v.priceCheckedAt = priceAt;
  if (sections.length) v.sections = sections;
  return v;
}

export function cleanCoach(raw: unknown): Coach | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const id = r['id'];
  if (typeof id !== 'string' || !ENTRY_ID.test(id) || typeof r['updatedAt'] !== 'string') return undefined;
  const name = str(r['name'], 120);
  if (r['deleted'] === true) return { id, name: name ?? '', sports: [], createdAt: r['updatedAt'], updatedAt: r['updatedAt'], deleted: true };
  if (!name) return undefined;
  const c: Coach = {
    id,
    name,
    sports: (Array.isArray(r['sports']) ? r['sports'] : []).filter(sportOk),
    createdAt: str(r['createdAt'], 40) ?? r['updatedAt'],
    updatedAt: r['updatedAt'],
  };
  if (typeof r['photo'] === 'string' && PHOTO_ID.test(r['photo'])) c.photo = r['photo'];
  for (const k of ['experience', 'achievements', 'bio'] as const) {
    const s = str(r[k], 3000);
    if (s) c[k] = s;
  }
  const p = phone(r['phone']);
  const wa = phone(r['whatsapp']);
  const ig = handle(r['instagram']);
  if (p) c.phone = p;
  if (wa) c.whatsapp = wa;
  if (ig) c.instagram = ig;
  return c;
}

export const cleanVenues = (list: unknown): Venue[] =>
  (Array.isArray(list) ? list : []).map(cleanVenue).filter((v): v is Venue => !!v);
export const cleanCoaches = (list: unknown): Coach[] =>
  (Array.isArray(list) ? list : []).map(cleanCoach).filter((c): c is Coach => !!c);
