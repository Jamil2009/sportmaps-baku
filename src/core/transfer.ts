import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { getPhoto, localVenues, removeLocalVenue, removePhoto, saveLocalVenue, savePhoto } from './store';
import type { Venue } from './types';

/**
 * Moving drafts between devices without any server: the phone packs its drafts and photos into
 * a zip (share it to yourself in Telegram, or save it), the computer imports the zip.
 */
export async function exportDrafts(): Promise<{ file: File; venues: number; photos: number }> {
  const venues = await localVenues();
  const files: Record<string, Uint8Array> = {};
  let photos = 0;
  for (const id of new Set(venues.flatMap((v) => v.photos))) {
    const p = await getPhoto(id);
    if (!p) continue;
    files[`photos/${id}.jpg`] = new Uint8Array(await p.full.arrayBuffer());
    files[`photos/${id}_t.jpg`] = new Uint8Array(await p.thumb.arrayBuffer());
    photos++;
  }
  files['drafts.json'] = strToU8(JSON.stringify({ app: 'sportmaps-baku', exportedAt: new Date().toISOString(), venues }, null, 1));
  const zip = zipSync(files, { level: 0 }); // JPEGs don't compress further
  const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
  const file = new File([zip.slice().buffer as ArrayBuffer], `sportmaps-drafts-${stamp}.zip`, { type: 'application/zip' });
  return { file, venues: venues.length, photos };
}

/** Imports a drafts zip; a newer version of the same venue wins. */
export async function importDrafts(zipFile: Blob): Promise<{ venues: number; photos: number }> {
  const files = unzipSync(new Uint8Array(await zipFile.arrayBuffer()));
  const json = files['drafts.json'];
  if (!json) throw new Error('drafts.json missing');
  const data = JSON.parse(strFromU8(json)) as { app?: string; venues?: Venue[] };
  if (data.app !== 'sportmaps-baku' || !Array.isArray(data.venues)) throw new Error('not a SportMaps file');
  const existing = new Map((await localVenues()).map((v) => [v.id, v]));
  let venues = 0;
  let photos = 0;
  for (const v of data.venues) {
    const mine = existing.get(v.id);
    if (mine && mine.updatedAt >= v.updatedAt) continue;
    for (const id of v.photos) {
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
    await saveLocalVenue(v);
    venues++;
  }
  return { venues, photos };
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

/**
 * Writes the published list plus drafts into public/data (dev server only). Then
 * `git commit` + `git push` puts them on the site.
 */
export async function publishToRepo(published: Venue[]): Promise<{ venues: number }> {
  const drafts = await localVenues();
  for (const id of new Set(drafts.flatMap((v) => v.photos))) {
    const p = await getPhoto(id);
    if (!p) continue; // already published
    for (const [name, blob] of [[`${id}.jpg`, p.full], [`${id}_t.jpg`, p.thumb]] as const) {
      const res = await fetch(`/__sportmaps/photo/${name}`, { method: 'POST', body: blob });
      if (!res.ok) throw new Error(`photo ${name}: ${res.status}`);
    }
  }
  const byId = new Map(published.map((v) => [v.id, v]));
  for (const d of drafts) {
    // Deleting your own venue removes it; deleting an imported one keeps a tombstone.
    if (d.deleted && !d.id.startsWith('osm-')) byId.delete(d.id);
    else byId.set(d.id, d);
  }
  const venues = [...byId.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const res = await fetch('/__sportmaps/venues', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ generatedAt: new Date().toISOString(), venues }),
  });
  if (!res.ok) throw new Error(`venues.json: ${res.status}`);
  for (const d of drafts) {
    for (const id of d.photos) await removePhoto(id);
    await removeLocalVenue(d.id);
  }
  return { venues: drafts.length };
}
