import { useEffect, useState } from 'react';

export type Route =
  | { name: 'home' }
  | { name: 'venue'; id: string }
  /** The map with this place chosen: on a phone its card, on a computer the same as 'venue'. */
  | { name: 'pin'; id: string }
  | { name: 'add' }
  | { name: 'edit'; id: string }
  | { name: 'data' }
  | { name: 'check' }
  | { name: 'batch' }
  | { name: 'suggest' }
  | { name: 'report'; id: string; kind?: string }
  | { name: 'saved' }
  | { name: 'menu' }
  | { name: 'moderate' }
  | { name: 'about' }
  | { name: 'coaches' }
  | { name: 'coach'; id: string }
  | { name: 'coach-add' }
  | { name: 'coach-edit'; id: string };

export function parseHash(hash: string): Route {
  let parts: string[];
  try {
    parts = hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
  } catch {
    return { name: 'home' }; // a broken link (bad %-escape) must not blank the app
  }
  if (parts[0] === 'v' && parts[1]) return { name: 'venue', id: parts[1] };
  if (parts[0] === 'pin' && parts[1]) return { name: 'pin', id: parts[1] };
  if (parts[0] === 'add') return { name: 'add' };
  if (parts[0] === 'edit' && parts[1]) return { name: 'edit', id: parts[1] };
  if (parts[0] === 'data') return { name: 'data' };
  if (parts[0] === 'check') return { name: 'check' };
  if (parts[0] === 'batch') return { name: 'batch' };
  if (parts[0] === 'suggest') return { name: 'suggest' };
  if (parts[0] === 'report' && parts[1]) return { name: 'report', id: parts[1], ...(parts[2] ? { kind: parts[2] } : {}) };
  if (parts[0] === 'saved') return { name: 'saved' };
  if (parts[0] === 'menu') return { name: 'menu' };
  if (parts[0] === 'moderate') return { name: 'moderate' };
  if (parts[0] === 'about') return { name: 'about' };
  if (parts[0] === 'coaches') return parts[1] === 'add' ? { name: 'coach-add' } : { name: 'coaches' };
  if (parts[0] === 'coach' && parts[1])
    return parts[2] === 'edit' ? { name: 'coach-edit', id: parts[1] } : { name: 'coach', id: parts[1] };
  return { name: 'home' };
}

const notify = () => window.dispatchEvent(new HashChangeEvent('hashchange'));

/** Opens a screen as a new history entry, marked as ours so "back" knows it can go back. */
export const go = (path: string) => {
  if (location.hash === `#${path}`) return;
  history.pushState({ sm: true }, '', `#${path}`);
  notify();
};

/** Replaces the current screen (after saving a form, so "back" does not reopen the form). */
export const replaceRoute = (path: string) => {
  history.replaceState(history.state, '', `#${path}`);
  notify();
};

/**
 * Back inside the app: the previous screen if we opened this one, otherwise (opened from a
 * shared link or a restored tab) the fallback screen, never out of the site.
 */
export const goBack = (fallback: string) => {
  if ((history.state as { sm?: boolean } | null)?.sm) history.back();
  else replaceRoute(fallback);
};

/**
 * The link to share for a place. On the published site that is the place's own page (built by
 * scripts/seo-pages.ts), so WhatsApp/Telegram show its name and photo and Google can find it;
 * a place too new for a page yet is sent on to the app by 404.html. In development: the app link.
 */
export const venueLink = (id: string, lang: string) =>
  import.meta.env.PROD
    ? new URL(`${lang}/v/${encodeURIComponent(id)}/`, location.origin + location.pathname).href
    : `${location.origin}${location.pathname}#/v/${encodeURIComponent(id)}`;

/** The list pages for search engines and people without the map ("all places", by sport). */
export const catalogLink = (lang: string) => new URL(`${lang}/`, location.origin + location.pathname).href;

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseHash(location.hash));
  useEffect(() => {
    const on = () => setRoute(parseHash(location.hash));
    window.addEventListener('hashchange', on);
    window.addEventListener('popstate', on);
    return () => {
      window.removeEventListener('hashchange', on);
      window.removeEventListener('popstate', on);
    };
  }, []);
  return route;
}

/** Share sheet if the phone has one, else copy. Tells whether a link was copied. */
export async function shareOrCopy(url: string, title?: string): Promise<'shared' | 'copied' | 'none'> {
  if (navigator.share) {
    try {
      await navigator.share(title ? { title, url } : { url });
      return 'shared';
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'none'; // the user closed the sheet
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    return 'copied';
  } catch {
    return 'none';
  }
}
