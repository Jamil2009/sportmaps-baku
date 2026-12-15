import { inBaku } from './geo';
import { isRemotePhoto, remotePhotoUrl } from './online';
import { getPhoto, savePhoto } from './store';

export interface ProcessedPhoto {
  id: string;
  gps?: { lat: number; lng: number };
  takenAt?: string;
}

export const newId = (prefix: string) =>
  prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

async function resize(file: Blob, maxSide: number, quality: number): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('encode failed'))), 'image/jpeg', quality),
  );
}

/**
 * Reads GPS and date from the photo's EXIF (if the phone kept them), then re-encodes it as a
 * smaller JPEG. Re-encoding drops all metadata, so published photos carry no location, time or
 * phone model.
 */
export async function addPhoto(file: File): Promise<ProcessedPhoto> {
  let gps: ProcessedPhoto['gps'];
  let takenAt: string | undefined;
  try {
    const exifr = (await import('exifr')).default; // loaded only when a photo is added
    // Two reads: with "pick", exifr skips the GPS block, so the position is read on its own.
    const pos = (await exifr.gps(file).catch(() => undefined)) as { latitude?: number; longitude?: number } | undefined;
    if (pos?.latitude && pos.longitude && inBaku(pos.latitude, pos.longitude)) gps = { lat: pos.latitude, lng: pos.longitude };
    const meta = (await exifr.parse(file, ['DateTimeOriginal']).catch(() => undefined)) as { DateTimeOriginal?: Date } | undefined;
    if (meta?.DateTimeOriginal instanceof Date) takenAt = meta.DateTimeOriginal.toISOString();
  } catch {
    // No EXIF: fine.
  }
  const id = newId('p_');
  await savePhoto({ id, ...(await reencode(file)) });
  return { id, ...(gps ? { gps } : {}), ...(takenAt ? { takenAt } : {}) };
}

/** Full-size and thumbnail JPEGs from any image (drops all metadata). */
export async function reencode(image: Blob): Promise<{ full: Blob; thumb: Blob }> {
  const [full, thumb] = await Promise.all([resize(image, 1600, 0.8), resize(image, 480, 0.72)]);
  return { full, thumb };
}

const urlCache = new Map<string, string>();

/** A local draft photo (object URL) or a published one (file in data/photos). */
export async function photoUrl(id: string, thumb: boolean): Promise<string> {
  const key = id + (thumb ? '_t' : '');
  const cached = urlCache.get(key);
  if (cached) return cached;
  if (isRemotePhoto(id)) return remotePhotoUrl(id, thumb);
  let url = `${import.meta.env.BASE_URL}data/photos/${key}.jpg`;
  try {
    const p = await getPhoto(id);
    if (p) url = URL.createObjectURL(thumb ? p.thumb : p.full);
  } catch {
    // IndexedDB blocked (private mode): published files only.
  }
  urlCache.set(key, url);
  return url;
}

/** After publishing, local blobs are gone and the files are served from data/photos. */
export const forgetPhotoUrls = () => {
  for (const u of urlCache.values()) if (u.startsWith('blob:')) URL.revokeObjectURL(u);
  urlCache.clear();
};
