import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { reencode } from './photos';
import {
  getPhoto,
  localCoaches,
  localVenues,
  removeLocalCoach,
  removeLocalVenue,
  removePhoto,
  saveLocalCoach,
  saveLocalVenue,
  savePhoto,
} from './store';
import type { Coach, Venue } from './types';
import { cleanCoaches, cleanVenues } from './validate';

const photosOf = (venues: Venue[], coaches: Coach[]) =>
  new Set([...venues.flatMap((v) => v.photos), ...coaches.flatMap((c) => (c.photo ? [c.photo] : []))]);

/** A drafts zip is a few photos per place: anything far larger is not ours. */
const MAX_ZIP = 300 * 1024 * 1024;
const MAX_PHOTO = 15 * 1024 * 1024;

/**
 * Moving drafts between devices without any server: the phone packs its drafts (places and
 * coaches) and photos into a zip (share it to yourself in Telegram, or save it), the computer
 * imports the zip.
 */
export async function exportDrafts(): Promise<{ file: File; venues: number; photos: number }> {
  const venues = await localVenues();
  const coaches = await localCoaches();
  const files: Record<string, Uint8Array> = {};
  let photos = 0;
  for (const id of photosOf(venues, coaches)) {
    const p = await getPhoto(id);
    if (!p) continue;
    files[`photos/${id}.jpg`] = new Uint8Array(await p.full.arrayBuffer());
    files[`photos/${id}_t.jpg`] = new Uint8Array(await p.thumb.arrayBuffer());
    photos++;
  }
  files['drafts.json'] = strToU8(
    JSON.stringify({ app: 'sportmaps-baku', exportedAt: new Date().toISOString(), venues, coaches }, null, 1),
  );
  const zip = zipSync(files, { level: 0 }); // JPEGs don't compress further
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`;
  const file = new File([zip.slice().buffer as ArrayBuffer], `sportmaps-drafts-${stamp}.zip`, { type: 'application/zip' });
  return { file, venues: venues.length + coaches.length, photos };
}

/**
 * Imports a drafts zip. An entry is skipped when this device or the published data already has
 * the same or a newer version, so re-importing an old zip can't bring old data back. Photos are
 * re-encoded, which also removes any metadata a hand-made zip might carry.
 */
export async function importDrafts(
  zipFile: Blob,
  published: { venues: Venue[]; coaches: Coach[] },
): Promise<{ venues: number; photos: number }> {
  if (zipFile.size > MAX_ZIP) throw new Error('file too large');
  const files = unzipSync(new Uint8Array(await zipFile.arrayBuffer()), {
    filter: (f) => f.name === 'drafts.json' || (/^photos\/p_[a-z0-9]+(_t)?\.jpg$/.test(f.name) && f.originalSize <= MAX_PHOTO),
  });
  const json = files['drafts.json'];
  if (!json) throw new Error('drafts.json missing');
  const data = JSON.parse(strFromU8(json)) as { app?: string; venues?: unknown; coaches?: unknown };
  if (data.app !== 'sportmaps-baku' || !Array.isArray(data.venues)) throw new Error('not a SportMaps file');
  const newest = new Map<string, string>();
  for (const x of [...published.venues, ...published.coaches, ...(await localVenues()), ...(await localCoaches())])
    if ((newest.get(x.id) ?? '') < x.updatedAt) newest.set(x.id, x.updatedAt);
  const isNewer = (x: { id: string; updatedAt: string }) => x.updatedAt > (newest.get(x.id) ?? '');

  let count = 0;
  let photos = 0;
  const importPhotos = async (ids: string[]) => {
    for (const id of ids) {
      const full = files[`photos/${id}.jpg`];
      if (!full) continue;
      try {
        await savePhoto({ id, ...(await reencode(new Blob([full.slice().buffer as ArrayBuffer], { type: 'image/jpeg' }))) });
        photos++;
      } catch {
        // not a readable image: skip it
      }
    }
  };
  for (const v of cleanVenues(data.venues).filter(isNewer)) {
    await importPhotos(v.photos);
    await saveLocalVenue(v);
    count++;
  }
  for (const c of cleanCoaches(data.coaches).filter(isNewer)) {
    await importPhotos(c.photo ? [c.photo] : []);
    await saveLocalCoach(c);
    count++;
  }
  return { venues: count, photos };
}

let publishCode: string | undefined;

/**
 * True when the dev server can write into the repository (npm run dev / npm run phone). On the
 * computer itself the server hands out its publish code; a phone on the Wi-Fi asks for it once
 * (it is printed in the terminal).
 */
export async function canPublishToRepo(): Promise<boolean> {
  if (!import.meta.env.DEV) return false;
  try {
    const res = await fetch('/__sportmaps/ping');
    if (!res.ok) return false;
    const body = (await res.json()) as { code?: string };
    publishCode = body.code ?? sessionStorage.getItem('sportmaps.code') ?? undefined;
    return true;
  } catch {
    return false;
  }
}

function headers(json: boolean): Record<string, string> {
  if (!publishCode) {
    publishCode = (prompt('Publish code (see the terminal):') ?? '').trim().toUpperCase();
    sessionStorage.setItem('sportmaps.code', publishCode);
  }
  return { 'X-SportMaps-Code': publishCode, ...(json ? { 'Content-Type': 'application/json' } : {}) };
}

async function post(url: string, body: BodyInit, json: boolean): Promise<Response> {
  const res = await fetch(url, { method: 'POST', headers: headers(json), body });
  if (res.status === 403) {
    publishCode = undefined;
    sessionStorage.removeItem('sportmaps.code');
  }
  if (!res.ok) throw new Error(`${url}: ${res.status} ${await res.text().catch(() => '')}`);
  return res;
}

/**
 * Sends this device's drafts to the dev server, which merges them into public/data on disk.
 * Then `git commit` + `git push` puts them on the site. Drafts changed while publishing stay.
 */
export async function publishToRepo(): Promise<{ venues: number; skipped: string[] }> {
  const drafts = await localVenues();
  const coachDrafts = await localCoaches();
  for (const id of photosOf(drafts, coachDrafts)) {
    const p = await getPhoto(id);
    if (!p) continue; // already published
    await post(`/__sportmaps/photo/${id}.jpg`, p.full, false);
    await post(`/__sportmaps/photo/${id}_t.jpg`, p.thumb, false);
  }
  const res = await post('/__sportmaps/publish', JSON.stringify({ venues: drafts, coaches: coachDrafts }), true);
  const result = (await res.json()) as { applied: number; skipped: string[] };
  // Forget only drafts that did not change while we were publishing.
  const sent = new Map([...drafts, ...coachDrafts].map((x) => [x.id, x.updatedAt]));
  const keepPhotos = new Set<string>();
  const nowVenues = await localVenues();
  const nowCoaches = await localCoaches();
  for (const v of nowVenues) {
    if (sent.get(v.id) === v.updatedAt) await removeLocalVenue(v.id);
    else v.photos.forEach((p) => keepPhotos.add(p));
  }
  for (const c of nowCoaches) {
    if (sent.get(c.id) === c.updatedAt) await removeLocalCoach(c.id);
    else if (c.photo) keepPhotos.add(c.photo);
  }
  for (const id of photosOf(drafts, coachDrafts)) if (!keepPhotos.has(id)) await removePhoto(id);
  return { venues: result.applied, skipped: result.skipped };
}
