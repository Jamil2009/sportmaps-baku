import type { Coach, Venue } from './types';

/**
 * Drafts live on this device in IndexedDB until they are published: venues you added or
 * changed, tombstones for deleted ones, and their photos. Works offline.
 */
const DB = 'sportmaps-baku';
let dbPromise: Promise<IDBDatabase> | undefined;

function db(): Promise<IDBDatabase> {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 2);
    req.onupgradeneeded = (e) => {
      // v1: venues + photos; v2: coaches.
      if (e.oldVersion < 1) {
        req.result.createObjectStore('venues', { keyPath: 'id' });
        req.result.createObjectStore('photos', { keyPath: 'id' });
      }
      if (e.oldVersion < 2) req.result.createObjectStore('coaches', { keyPath: 'id' });
    };
    req.onsuccess = () => {
      // Another tab with a newer version wants to upgrade: let it.
      req.result.onversionchange = () => {
        req.result.close();
        dbPromise = undefined;
      };
      resolve(req.result);
    };
    req.onerror = () => {
      dbPromise = undefined;
      reject(req.error ?? new Error('IndexedDB unavailable'));
    };
    // An old tab still holds the previous version open.
    req.onblocked = () => console.warn('SportMaps: close other tabs of this site to finish the update');
  });
  return dbPromise;
}

async function run<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const tx = (await db()).transaction(store, mode);
  const req = fn(tx.objectStore(store));
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve(req.result);
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB error'));
    // A full disk aborts the transaction instead of failing it.
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB aborted (storage full?)'));
  });
}

export interface StoredPhoto {
  id: string;
  full: Blob;
  thumb: Blob;
}

export const localVenues = () => run<Venue[]>('venues', 'readonly', (s) => s.getAll() as IDBRequest<Venue[]>);
export const saveLocalVenue = (v: Venue) => run('venues', 'readwrite', (s) => s.put(v));
export const removeLocalVenue = (id: string) => run('venues', 'readwrite', (s) => s.delete(id));
export const localCoaches = () => run<Coach[]>('coaches', 'readonly', (s) => s.getAll() as IDBRequest<Coach[]>);
export const saveLocalCoach = (c: Coach) => run('coaches', 'readwrite', (s) => s.put(c));
export const removeLocalCoach = (id: string) => run('coaches', 'readwrite', (s) => s.delete(id));
export const savePhoto = (p: StoredPhoto) => run('photos', 'readwrite', (s) => s.put(p));
export const getPhoto = (id: string) =>
  run<StoredPhoto | undefined>('photos', 'readonly', (s) => s.get(id) as IDBRequest<StoredPhoto | undefined>);
export const removePhoto = (id: string) => run('photos', 'readwrite', (s) => s.delete(id));
export const allPhotoIds = () => run<IDBValidKey[]>('photos', 'readonly', (s) => s.getAllKeys());

export async function clearLocal(): Promise<void> {
  await run('venues', 'readwrite', (s) => s.clear());
  await run('photos', 'readwrite', (s) => s.clear());
  await run('coaches', 'readwrite', (s) => s.clear());
}

/** Asks the browser not to evict drafts when storage is low (best effort). */
export const persistStorage = () => navigator.storage?.persist?.().catch(() => false);
