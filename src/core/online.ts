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

/** Venues published online; plain fetch, no library needed. */
export async function fetchOnlineVenues(): Promise<Venue[]> {
  if (!onlineEnabled) return [];
  try {
    const res = await fetch(`${URL_}/rest/v1/venues?select=data`, {
      // Only the apikey header: it works for both the legacy anon JWT and the newer
      // sb_publishable_… key, which is not a JWT and must not be sent as a Bearer token.
      headers: { apikey: KEY },
    });
    if (!res.ok) return [];
    return cleanVenues(((await res.json()) as { data: unknown }[]).map((r) => r.data));
  } catch {
    return [];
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

/** How many suggestions wait for review (moderators only; 0 for anyone else). */
export async function countPending(): Promise<number> {
  const sb = await client();
  const { count, error } = await sb.from('submissions').select('id', { count: 'exact', head: true }).eq('status', 'pending');
  return error ? 0 : (count ?? 0);
}

export async function listSubmissions(status: Submission['status'] = 'pending'): Promise<Submission[]> {
  const sb = await client();
  const { data, error } = await sb.from('submissions').select('*').eq('status', status).order('created_at', { ascending: true }).limit(100);
  if (error) throw new Error(error.message);
  return (data ?? []) as Submission[];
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
  const ids: string[] = [];
  for (const path of keepPhotos) {
    const { data, error } = await sb.storage.from('submissions').download(path);
    if (error || !data) throw new Error(error?.message ?? 'photo download failed');
    ids.push(await uploadPublicPhoto(sb, data));
  }
  await saveVenue(sb, { ...venue, photos: ids });
  const { error } = await sb
    .from('submissions')
    .update({ status: 'approved', reviewed_at: new Date().toISOString(), venue_id: venue.id })
    .eq('id', sub.id);
  if (error) throw new Error(error.message);
  await sb.storage.from('submissions').remove(sub.photos);
  return venue.id;
}

export async function rejectSubmission(sub: Submission, reason: string): Promise<void> {
  const sb = await client();
  const { error } = await sb
    .from('submissions')
    .update({ status: 'rejected', reviewed_at: new Date().toISOString(), reject_reason: reason.slice(0, 300) || null })
    .eq('id', sub.id);
  if (error) throw new Error(error.message);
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
