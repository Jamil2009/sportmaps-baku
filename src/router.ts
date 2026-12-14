import { useEffect, useState } from 'react';

export type Route =
  | { name: 'home' }
  | { name: 'venue'; id: string }
  | { name: 'add' }
  | { name: 'edit'; id: string }
  | { name: 'data' }
  | { name: 'coaches' }
  | { name: 'coach'; id: string }
  | { name: 'coach-add' }
  | { name: 'coach-edit'; id: string };

export function parseHash(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
  if (parts[0] === 'v' && parts[1]) return { name: 'venue', id: parts[1] };
  if (parts[0] === 'add') return { name: 'add' };
  if (parts[0] === 'edit' && parts[1]) return { name: 'edit', id: parts[1] };
  if (parts[0] === 'data') return { name: 'data' };
  if (parts[0] === 'coaches') return parts[1] === 'add' ? { name: 'coach-add' } : { name: 'coaches' };
  if (parts[0] === 'coach' && parts[1]) return parts[2] === 'edit' ? { name: 'coach-edit', id: parts[1] } : { name: 'coach', id: parts[1] };
  return { name: 'home' };
}

export const go = (path: string) => {
  location.hash = path;
};

export const venueLink = (id: string) => `${location.origin}${location.pathname}#/v/${encodeURIComponent(id)}`;

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseHash(location.hash));
  useEffect(() => {
    const on = () => setRoute(parseHash(location.hash));
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}
