import type { SupabaseClient } from '@supabase/supabase-js';
import { reencode } from './photos';
import { getPhoto, localVenues, removeLocalVenue, removePhoto } from './store';
import type { Venue } from './types';
import { cleanVenue, cleanVenues } from './validate';

/**
 * The online part (Supabase): visitors' suggestions, moderation, and venues published from a
 * phone. Configured at build time (VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY — the public key,
 * safe to ship). Without them the site works exactly as before, from the files in the repo.
 */
const URL_ = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.replace(/\/$/, '') ?? '';
const KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ?? '';
export const onlineEnabled = !!URL_ && !!KEY;

const AUTH_KEY = 'sportmaps.auth';
let clientPromise: Promise<SupabaseClient> | undefined;

/** The Supabase library is loaded only on the pages that need it. */
export function client(): Promise<SupabaseClient> {
  if (!onlineEnabled) return Promise.reject(new Error('online part is not configured'));
  clientPromise ??= import('@supabase/supabase-js').then(({ createClient }) =>
    createClient(URL_, KEY, { auth: { persistSession: true, storageKey: AUTH_KEY, detectSessionInUrl: false } }),
  );
  return clientPromise;
}

/** Someone has logged in on this device before (so it's worth loading the library at start). */
export const hasStoredLogin = () => onlineEnabled && !!localStorage.getItem(AUTH_KEY);

/** Published photos in the public "photos" bucket have ids starting with r_. */
export const isRemotePhoto = (id: string) => id.startsWith('r_');
export const remotePhotoUrl = (id: string, thumb: boolean) =>
  `${URL_}/storage/v1/object/public/photos/${id}${thumb ? '_t' : ''}.jpg`;

const ONLINE_CACHE = 'sportmaps.onlineVenues';
const PAGE_ROWS = 1000;

/**
 * Venues published online; plain fetch, no library needed. Read page by page (the server sends
 * at most 1000 rows at a time). The last good answer is kept on the device, so these places stay
 * visible offline or while Supabase is unreachable.
 */
export async function fetchOnlineVenues(): Promise<Venue[]> {
  if (!onlineEnabled) return [];
  try {
    const rows: unknown[] = [];
    // A slow or sleeping server must not hold up the whole site: after 4 s use the saved copy.
    const signal = AbortSignal.timeout?.(4000);
    for (let from = 0; ; from += PAGE_ROWS) {
      const res = await fetch(`${URL_}/rest/v1/venues?select=data&order=id&limit=${PAGE_ROWS}&offset=${from}`, {
        // Only the apikey header: it works for both the legacy anon JWT and the newer
        // sb_publishable_… key, which is not a JWT and must not be sent as a Bearer token.
        headers: { apikey: KEY },
        ...(signal ? { signal } : {}),
      });
      if (!res.ok) throw new Error(`venues ${res.status}`);
      const page = (await res.json()) as { data: unknown }[];
      rows.push(...page.map((r) => r.data));
      if (page.length < PAGE_ROWS) break;
    }
    try {
      localStorage.setItem(ONLINE_CACHE, JSON.stringify(rows));
    } catch {
      // storage full or blocked: just no offline copy
    }
    return cleanVenues(rows);
  } catch {
    try {
      return cleanVenues(JSON.parse(localStorage.getItem(ONLINE_CACHE) ?? '[]') as unknown[]);
    } catch {
      return [];
    }
  }
}

// ── Suggestions ───────────────────────────────────────────────────────────────────────────────

export interface Suggestion {
  venue: Omit<Venue, 'photos' | 'id' | 'createdAt' | 'updatedAt' | 'source'>;
  /** Already re-encoded JPEGs (no metadata). */
  photos: Blob[];
  contact?: string;
}

export async function sendSuggestion(s: Suggestion, progress: (done: number, total: number) => void): Promise<void> {
  const sb = await client();
  const id = crypto.randomUUID();
  const paths: string[] = [];
  for (const [i, blob] of s.photos.entries()) {
    const path = `pending/${id}/${i + 1}.jpg`;
    const { error } = await sb.storage.from('submissions').upload(path, blob, { contentType: 'image/jpeg', upsert: false });
    if (error) throw new Error(error.message);
    paths.push(path);
    progress(i + 1, s.photos.length);
  }
  const { error } = await sb.from('submissions').insert({
    id,
    data: s.venue,
    photos: paths,
    contact: s.contact?.trim() || null,
    consent: true,
  });
  if (error) throw new Error(error.message);
}

// ── Moderation ────────────────────────────────────────────────────────────────────────────────

export interface Submission {
  id: string;
  created_at: string;
  status: 'pending' | 'approved' | 'rejected';
  data: Record<string, unknown>;
  photos: string[];
  contact: string | null;
  reject_reason: string | null;
}

export async function signIn(email: string, password: string): Promise<void> {
  const sb = await client();
  const { error } = await sb.auth.signInWithPassword({ email: email.trim(), password });
  if (error) throw new Error(error.message);
}

export async function signOut(): Promise<void> {
  await (await client()).auth.signOut();
}

/** The logged-in moderator's e-mail, or undefined (not logged in, or not on the moderators list). */
export async function currentModerator(): Promise<string | undefined> {
  if (!onlineEnabled) return undefined;
  const sb = await client();
  const { data } = await sb.auth.getSession();
  const email = data.session?.user.email;
  if (!email) return undefined;
  const { data: ok } = await sb.rpc('is_moderator');
  return ok === true ? email : undefined;
}

/** How many suggestions and reports wait for review (moderators only; 0 for anyone else). */
export async function countPending(): Promise<number> {
  const sb = await client();
  const [subs, reps] = await Promise.all([
    sb.from('submissions').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
    sb.from('reports').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
  ]);
  return (subs.error ? 0 : (subs.count ?? 0)) + (reps.error ? 0 : (reps.count ?? 0));
}

// ── Reports: "something is wrong with this place" ───────────────────────────────────────────────

export type ReportKind = 'closed' | 'phone' | 'hours' | 'schedule' | 'location' | 'photos' | 'other';
export const REPORT_KINDS: ReportKind[] = ['closed', 'phone', 'hours', 'schedule', 'location', 'photos', 'other'];

export interface Report {
  id: string;
  created_at: string;
  status: 'pending' | 'done' | 'dismissed';
  venue_id: string;
  venue_name: string | null;
  kind: ReportKind;
  message: string | null;
  photos: string[];
  contact: string | null;
}

/** A visitor's report about a place; photos (already re-encoded) go to the private bucket first. */
export async function sendReport(
  r: { venueId: string; venueName: string; kind: ReportKind; message?: string; contact?: string; photos: Blob[] },
  progress: (done: number, total: number) => void,
): Promise<void> {
  const sb = await client();
  const id = crypto.randomUUID();
  const paths: string[] = [];
  for (const [i, blob] of r.photos.entries()) {
    const path = `pending/${id}/${i + 1}.jpg`;
    const { error } = await sb.storage.from('submissions').upload(path, blob, { contentType: 'image/jpeg', upsert: false });
    if (error) throw new Error(error.message);
    paths.push(path);
    progress(i + 1, r.photos.length);
  }
  const { error } = await sb.from('reports').insert({
    id,
    venue_id: r.venueId,
    venue_name: r.venueName.slice(0, 160),
    kind: r.kind,
    message: r.message?.trim().slice(0, 1000) || null,
    contact: r.contact?.trim().slice(0, 150) || null,
    photos: paths,
  });
  if (error) throw new Error(error.message);
}

export async function listReports(): Promise<Report[]> {
  const sb = await client();
  const { data, error } = await sb.from('reports').select('*').eq('status', 'pending').order('created_at', { ascending: true }).limit(100);
  if (error) throw new Error(error.message);
  return (data ?? []) as Report[];
}

/** Done (fixed) or dismissed: only while still pending; then its private photos are removed. */
export async function closeReport(rep: Report, status: 'done' | 'dismissed'): Promise<void> {
  const sb = await client();
  const { data, error } = await sb
    .from('reports')
    .update({ status, reviewed_at: new Date().toISOString() })
    .eq('id', rep.id)
    .eq('status', 'pending')
    .select('id');
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error(ALREADY_REVIEWED);
  if (rep.photos.length) await sb.storage.from('submissions').remove(rep.photos);
}

/** The chosen photos of a report go public and are added to the place, which is saved online. */
export async function addReportPhotos(rep: Report, venue: Venue, keep: string[]): Promise<void> {
  const sb = await client();
  const ids: string[] = [];
  for (const path of keep) {
    const { data, error } = await sb.storage.from('submissions').download(path);
    if (error || !data) throw new Error(error?.message ?? 'photo download failed');
    ids.push(await uploadPublicPhoto(sb, data));
  }
  await saveVenue(sb, { ...venue, photos: [...venue.photos, ...ids], updatedAt: new Date().toISOString() });
  await closeReport(rep, 'done');
}

export async function listSubmissions(status: Submission['status'] = 'pending'): Promise<Submission[]> {
  const sb = await client();
  const { data, error } = await sb.from('submissions').select('*').eq('status', status).order('created_at', { ascending: true }).limit(100);
  if (error) throw new Error(error.message);
  return (data ?? []) as Submission[];
}

/**
 * Photos left behind by suggestions that never arrived (the visitor closed the page, lost the
 * connection or hit a limit after the photos were uploaded), plus photos of suggestions already
 * reviewed. Runs quietly when the moderator opens moderation; files younger than an hour are
 * kept, because a visitor may still be sending them. Returns how many files were removed.
 */
export async function cleanAbandonedUploads(minAgeMs = 60 * 60 * 1000): Promise<number> {
  const sb = await client();
  const bucket = sb.storage.from('submissions');
  const { data: folders, error } = await bucket.list('pending', { limit: 1000 });
  if (error || !folders?.length) return 0;
  const ids = folders.map((f) => f.name).filter((n) => /^[0-9a-f-]{36}$/.test(n));
  // Folders belong to suggestions or to reports (same bucket).
  const status = new Map<string, string>();
  for (const table of ['submissions', 'reports'] as const)
    for (let i = 0; i < ids.length; i += 100) {
      const { data, error: e } = await sb.from(table).select('id,status').in('id', ids.slice(i, i + 100));
      if (e) return 0; // not sure what is what: remove nothing
      for (const r of data ?? []) status.set(r.id as string, r.status as string);
    }
  const old = Date.now() - minAgeMs;
  const doomed: string[] = [];
  for (const id of ids) {
    const s = status.get(id);
    if (s === 'pending') continue;
    const { data: files } = await bucket.list(`pending/${id}`, { limit: 20 });
    for (const f of files ?? []) {
      const made = Date.parse(f.created_at ?? '');
      // Reviewed: always remove. No suggestion at all: only once it is clearly abandoned.
      if (s || (made && made < old)) doomed.push(`pending/${id}/${f.name}`);
    }
  }
  if (doomed.length) await bucket.remove(doomed);
  return doomed.length;
}

/** Temporary links to a suggestion's private photos (1 hour). */
export async function submissionPhotoUrls(paths: string[]): Promise<Record<string, string>> {
  if (!paths.length) return {};
  const sb = await client();
  const { data, error } = await sb.storage.from('submissions').createSignedUrls(paths, 3600);
  if (error) throw new Error(error.message);
  const out: Record<string, string> = {};
  for (const d of data ?? []) if (d.signedUrl && d.path) out[d.path] = d.signedUrl;
  return out;
}

/** Shown when a suggestion was already approved/rejected, or the moderator login expired. */
export const ALREADY_REVIEWED = 'This suggestion was already reviewed, or your login expired. Reload the page.';

const newRemoteId = () => 'r_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

/** Puts a photo (full + thumbnail) into the public bucket; returns its r_ id. */
async function uploadPublicPhoto(sb: SupabaseClient, image: Blob): Promise<string> {
  const id = newRemoteId();
  const { full, thumb } = await reencode(image);
  for (const [name, blob] of [[`${id}.jpg`, full], [`${id}_t.jpg`, thumb]] as const) {
    const { error } = await sb.storage.from('photos').upload(name, blob, { contentType: 'image/jpeg', upsert: true });
    if (error) throw new Error(error.message);
  }
  return id;
}

async function saveVenue(sb: SupabaseClient, v: Venue): Promise<void> {
  const clean = v.deleted ? v : cleanVenue(v);
  if (!clean) throw new Error(`invalid venue ${v.id}`);
  const { error } = await sb.from('venues').upsert({ id: clean.id, data: clean, updated_at: new Date().toISOString() });
  if (error) throw new Error(error.message);
}

/** Approve: chosen photos go public, the (edited) venue is published, the suggestion is closed. */
export async function approveSubmission(sub: Submission, venue: Venue, keepPhotos: string[]): Promise<string> {
  const sb = await client();
  // Already handled (on another device, or a second tap)? Then don't publish it twice.
  const { data: still, error: checkError } = await sb.from('submissions').select('status').eq('id', sub.id).maybeSingle();
  if (checkError) throw new Error(checkError.message);
  if (!still || still.status !== 'pending') throw new Error(ALREADY_REVIEWED);
  const ids: string[] = [];
  for (const path of keepPhotos) {
    const { data, error } = await sb.storage.from('submissions').download(path);
    if (error || !data) throw new Error(error?.message ?? 'photo download failed');
    ids.push(await uploadPublicPhoto(sb, data));
  }
  await saveVenue(sb, { ...venue, photos: ids });
  const { data, error } = await sb
    .from('submissions')
    .update({ status: 'approved', reviewed_at: new Date().toISOString(), venue_id: venue.id })
    .eq('id', sub.id)
    .eq('status', 'pending')
    .select('id');
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error(ALREADY_REVIEWED);
  await sb.storage.from('submissions').remove(sub.photos);
  return venue.id;
}

export async function rejectSubmission(sub: Submission, reason: string): Promise<void> {
  const sb = await client();
  const { data, error } = await sb
    .from('submissions')
    .update({ status: 'rejected', reviewed_at: new Date().toISOString(), reject_reason: reason.slice(0, 300) || null })
    .eq('id', sub.id)
    .eq('status', 'pending')
    .select('id');
  if (error) throw new Error(error.message);
  // Nothing changed (already reviewed, or the login ran out): keep the photos.
  if (!data?.length) throw new Error(ALREADY_REVIEWED);
  await sb.storage.from('submissions').remove(sub.photos);
}

/**
 * The owner's drafts straight to the site, from the phone: local photos are uploaded to the
 * public bucket, venues (and deletions) are saved online. Drafts changed meanwhile stay.
 */
export async function publishDraftsOnline(): Promise<number> {
  const sb = await client();
  const drafts = await localVenues();
  let n = 0;
  for (const d of drafts) {
    // A newer copy online (edited from another device) wins: this draft stays on the phone.
    const { data: online } = await sb.from('venues').select('data').eq('id', d.id).maybeSingle();
    const onlineUpdated = (online?.data as { updatedAt?: unknown } | undefined)?.updatedAt;
    if (typeof onlineUpdated === 'string' && onlineUpdated > d.updatedAt) continue;
    const photos: string[] = [];
    for (const id of d.photos) {
      const local = await getPhoto(id);
      photos.push(local ? await uploadPublicPhoto(sb, local.full) : id);
    }
    await saveVenue(sb, { ...d, photos });
    const now = (await localVenues()).find((x) => x.id === d.id);
    if (now && now.updatedAt === d.updatedAt) {
      for (const id of d.photos) await removePhoto(id);
      await removeLocalVenue(d.id);
    }
    n++;
  }
  return n;
}
