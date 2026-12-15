/**
 * Saved places live only on this device (localStorage): no account, nothing sent anywhere.
 */
const KEY = 'sportmaps.favorites';

function load(): Set<string> {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown;
    return new Set(Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string') : []);
  } catch {
    return new Set();
  }
}

let cache: Set<string> | undefined;

export const isFavorite = (id: string) => (cache ??= load()).has(id);

/** Adds or removes a place; returns whether it is saved now. */
export function toggleFavorite(id: string): boolean {
  const set = (cache ??= load());
  if (set.has(id)) set.delete(id);
  else set.add(id);
  localStorage.setItem(KEY, JSON.stringify([...set]));
  window.dispatchEvent(new Event('sportmaps-favorites'));
  return set.has(id);
}
