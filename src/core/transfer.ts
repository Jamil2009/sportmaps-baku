import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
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

const photosOf = (venues: Venue[], coaches: Coach[]) =>
  new Set([...venues.flatMap((v) => v.photos), ...coaches.flatMap((c) => (c.photo ? [c.photo] : []))]);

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

/** Imports a drafts zip; a newer version of the same venue or coach wins. */
export async function importDrafts(zipFile: Blob): Promise<{ venues: number; photos: number }> {
  const files = unzipSync(new Uint8Array(await zipFile.arrayBuffer()));
  const json = files['drafts.json'];
  if (!json) throw new Error('drafts.json missing');
  const data = JSON.parse(strFromU8(json)) as { app?: string; venues?: Venue[]; coaches?: Coach[] };
  if (data.app !== 'sportmaps-baku' || !Array.isArray(data.venues)) throw new Error('not a SportMaps file');
  const myVenues = new Map((await localVenues()).map((v) => [v.id, v]));
  const myCoaches = new Map((await localCoaches()).map((c) => [c.id, c]));
  let count = 0;
  let photos = 0;
  const importPhotos = async (ids: string[]) => {
    for (const id of ids) {
      const full = files[`photos/${id}.jpg`];
      const thumb = files[`photos/${id}_t.jpg`];
      if (!full || !thumb || !/^p_[a-z0-9]+$/.test(id)) continue;
      await savePhoto({
        id,
        full: new Blob([full.slice().buffer as ArrayBuffer], { type: 'image/jpeg' }),
        thumb: new Blob([thumb.slice().buffer as ArrayBuffer], { type: 'image/jpeg' }),
      });
      photos++;
    }
  };
  for (const v of data.venues) {
    const mine = myVenues.get(v.id);
    if (mine && mine.updatedAt >= v.updatedAt) continue;
    await importPhotos(v.photos);
    await saveLocalVenue(v);
    count++;
  }
  for (const c of data.coaches ?? []) {
    const mine = myCoaches.get(c.id);
    if (mine && mine.updatedAt >= c.updatedAt) continue;
    await importPhotos(c.photo ? [c.photo] : []);
    await saveLocalCoach(c);
    count++;
  }
  return { venues: count, photos };
}

/** True when the dev server can write into the repository (npm run dev / npm run phone). */
export async function canPublishToRepo(): Promise<boolean> {
  if (!import.meta.env.DEV) return false;
  try {
    return (await fetch('/__sportmaps/ping')).ok;
  } catch {
    return false;
  }
}

function mergeForPublish<T extends { id: string; deleted?: boolean; createdAt: string }>(published: T[], drafts: T[]): T[] {
  const byId = new Map(published.map((x) => [x.id, x]));
  for (const d of drafts) {
    // Deleting your own entry removes it; deleting an imported OSM venue keeps a tombstone.
    if (d.deleted && !d.id.startsWith('osm-')) byId.delete(d.id);
    else byId.set(d.id, d);
  }
  return [...byId.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

/**
 * Writes the published lists plus drafts into public/data (dev server only). Then
 * `git commit` + `git push` puts them on the site.
 */
export async function publishToRepo(publishedVenues: Venue[], publishedCoaches: Coach[]): Promise<{ venues: number }> {
  const drafts = await localVenues();
  const coachDrafts = await localCoaches();
  for (const id of photosOf(drafts, coachDrafts)) {
    const p = await getPhoto(id);
    if (!p) continue; // already published
    for (const [name, blob] of [[`${id}.jpg`, p.full], [`${id}_t.jpg`, p.thumb]] as const) {
      const res = await fetch(`/__sportmaps/photo/${name}`, { method: 'POST', body: blob });
      if (!res.ok) throw new Error(`photo ${name}: ${res.status}`);
    }
  }
  const now = new Date().toISOString();
  const res = await fetch('/__sportmaps/venues', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      generatedAt: now,
      venues: mergeForPublish(publishedVenues, drafts),
      coaches: mergeForPublish(publishedCoaches, coachDrafts),
    }),
  });
  if (!res.ok) throw new Error(`venues.json: ${res.status}`);
  for (const d of drafts) {
    for (const id of d.photos) await removePhoto(id);
    await removeLocalVenue(d.id);
  }
  for (const c of coachDrafts) {
    if (c.photo) await removePhoto(c.photo);
    await removeLocalCoach(c.id);
  }
  return { venues: drafts.length + coachDrafts.length };
}
