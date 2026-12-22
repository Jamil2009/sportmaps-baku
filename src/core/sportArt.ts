import type { SportId } from './types';

/**
 * The things people play with, in their own colours: a green-and-white football, a blue dumbbell,
 * a red glove. Drawn for this project on a 32 × 32 grid; used on the map, in lists and in filters.
 */
const S = 'stroke-linecap="round" stroke-linejoin="round"';
const turn = (n: number, d: string) => Array.from({ length: n }, (_, i) => `<g transform="rotate(${(360 / n) * i} 16 16)">${d}</g>`).join('');

const glove = (main: string, edge: string) =>
  `<g stroke="${edge}" stroke-width="1.5" ${S}><path fill="${main}" d="M9.5 24.5v-3.2C6.300 20.600 4 18.200 4 15.200c0-2.300 1.700-3.900 3.700-3.900.6 0 1.200.1 1.800.4C9.900 7.200 13 4 17.300 4h2.200C24.300 4 28 7.600 28 12.300c0 4.300-1.600 7-4.500 9.200v3z"/><rect x="8.500" y="23.500" width="16" height="5.500" rx="1.800" fill="#fff"/></g><path d="M9.500 12c.4 2.600 2 4.100 4.700 4.300" fill="none" stroke="${edge}" stroke-width="1.500" ${S}/><path d="M19 7.500c2.800 0 4.800 1.600 5.300 4" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="1.800" ${S}/>`;

const jacket = (cloth: string, edge: string, belt: string, collar = 'none') =>
  `<g stroke="${edge}" stroke-width="1.500" ${S}><path fill="${cloth}" d="M11.500 3.500 4 7.500l-1.500 9 5 1 1-3v14.300h15V14.500l1 3 5-1L28 7.500l-7.500-4L16 9z"/><path fill="${collar}" d="M11.500 3.500 16 9l4.500-5.500-2.200 6.700L16 14.500z"/><path fill="none" d="m11.500 3.500 6 12.500M20.500 3.500 15 13"/></g><path d="M8.500 19h15" stroke="${belt}" stroke-width="3.200"/><path d="m16 19.500-2.500 5.500M16 19.500l2.700 5" stroke="${belt}" stroke-width="2.400" ${S}/>`;

const ART: Record<SportId, string> = {
  football:
    `<circle cx="16" cy="16" r="12.800" fill="#fff" stroke="#17803d" stroke-width="1.800"/><path fill="#1f9d4d" d="m16 11 4.800 3.500-1.900 5.600h-5.800l-1.900-5.600z"/>` +
    turn(5, `<path d="M16 11V7" stroke="#17803d" stroke-width="1.500"/><path fill="#1f9d4d" d="M11.900 4.200 16 7.400l4.100-3.200a12.800 12.800 0 0 0-8.200 0z"/>`),
  basketball: `<circle cx="16" cy="16" r="12.800" fill="#f28a2e" stroke="#7c3a0c" stroke-width="1.700"/><path fill="none" stroke="#7c3a0c" stroke-width="1.600" d="M16 3.200v25.600M3.200 16h25.600M7 6.900c5 4.900 5 13.300 0 18.200M25 6.900c-5 4.900-5 13.300 0 18.200"/>`,
  volleyball:
    `<circle cx="16" cy="16" r="12.800" fill="#ffd84a" stroke="#1f4f9c" stroke-width="1.700"/>` +
    turn(3, `<path fill="#3b7fdb" stroke="#1f4f9c" stroke-width="1.300" stroke-linejoin="round" d="M16 16c-.8-4.600.6-9 4.300-12.100 1.700.6 3.200 1.600 4.500 2.900-3.200 1.600-5 4.700-4.800 8z"/>`),
  tennis: `<circle cx="16" cy="16" r="12.800" fill="#d3e83a" stroke="#7d9110" stroke-width="1.700"/><path fill="none" stroke="#fff" stroke-width="2.200" ${S} d="M7.400 7.300c4.600 4.700 4.600 12.700 0 17.400M24.600 7.300c-4.600 4.700-4.600 12.700 0 17.400"/>`,
  table_tennis: `<g transform="rotate(38 16 16)" stroke-width="1.500"><rect x="13.200" y="19" width="5.600" height="11.500" rx="2.200" fill="#d79a5b" stroke="#7e4d1d"/><path fill="#e23b45" stroke="#8c1b24" d="M16 1.800c5.900 0 9.800 4 9.800 9.300 0 4.200-2.300 7.400-5.300 9.200h-9c-3-1.800-5.300-5-5.300-9.200 0-5.300 3.900-9.300 9.800-9.300z"/></g><circle cx="26" cy="25.500" r="3.300" fill="#fff" stroke="#7b8494" stroke-width="1.400"/>`,
  handball: `<circle cx="16" cy="16" r="12.800" fill="#23a6a0" stroke="#0d5d59" stroke-width="1.700"/>${turn(3, `<path fill="none" stroke="#fff" stroke-width="1.800" ${S} d="M16 16c0-4.500 2-8.500 6-10.800M16 16c-3-2.800-6.700-3.700-10.300-2.800"/>`)}`,
  boxing: glove('#e0303c', '#861520'),
  kickboxing: `${glove('#f0632a', '#8a2f0d')}<path fill="#ffd23f" stroke="#b27a00" stroke-width="1" stroke-linejoin="round" d="m19.500 10-5.300 6h3.300l-1.700 5 5.700-6.600h-3.400z"/>`,
  mma: `<g stroke="#15181f" stroke-width="1.500" ${S}><path fill="#f0b98d" d="M9 13V6.500a2.300 2.300 0 0 1 4.500 0 2.300 2.300 0 0 1 4.500-.7 2.300 2.300 0 0 1 4.500.9A2.200 2.200 0 0 1 26.500 8v6z"/><path fill="#f0b98d" d="M8.500 13.500c-2.600-1-4.500.7-4 3 .5 2 2 3.500 4.500 4.500z"/><path fill="#3a4150" d="M8.500 11.500h18V18c0 2.300-1 4.300-2.500 5.700H10.500C9 22 8.500 20 8.500 18z"/><rect x="9.500" y="23.500" width="15.500" height="5.300" rx="1.700" fill="#e0303c"/></g><path fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="1.300" d="M13.500 8v5M18 8v5M22.500 8v5"/>`,
  wrestling: `<g stroke="#7d1420" stroke-width="1.500" ${S}><path fill="#e0303c" d="M9.500 3h3.700v5.300c0 2 1.100 3.400 2.800 3.400s2.800-1.400 2.800-3.400V3h3.700v7c0 2.800 2 4 2 7.200L23.400 29h-5.200L16 22.500 13.800 29H8.600L7.500 17.200c0-3.200 2-4.400 2-7.200z"/></g><path fill="none" stroke="#fff" stroke-width="2" ${S} d="M10.300 16.500 11 26M21.700 16.500 21 26"/>`,
  judo: jacket('#fff', '#4b5563', '#1d2129'),
  karate: jacket('#fff', '#4b5563', '#d92f3a'),
  taekwondo: jacket('#fff', '#4b5563', '#2563eb', '#1d2129'),
  sambo: jacket('#e0303c', '#7d1420', '#fff'),
  martial_arts: jacket('#fff', '#4b5563', '#f08a24'),
  gym: `<g transform="rotate(-32 16 16)" stroke="#123a8c" stroke-width="1.400" stroke-linejoin="round"><rect x="9" y="14" width="14" height="4" fill="#c3cad6" stroke="#5d6778"/><rect x="1.800" y="10.500" width="4.500" height="11" rx="1.700" fill="#5b93f5"/><rect x="25.700" y="10.500" width="4.500" height="11" rx="1.700" fill="#5b93f5"/><rect x="5.800" y="6.800" width="5" height="18.400" rx="2" fill="#2f6fed"/><rect x="21.200" y="6.800" width="5" height="18.400" rx="2" fill="#2f6fed"/></g>`,
  swimming: `<g fill="none" ${S}><path stroke="#a8622f" stroke-width="5.600" d="M7.500 9.500h5l4 3.800L9 18"/><path stroke="#f2b184" stroke-width="3.200" d="M7.500 9.500h5l4 3.800L9 18"/></g><circle cx="23.500" cy="11.800" r="3.800" fill="#e94b3c" stroke="#8c1b24" stroke-width="1.400"/><g fill="none" ${S}><path stroke="#0b76b3" stroke-width="3.600" d="M3 20.500c2.200-2 4.300-2 6.500 0s4.300 2 6.500 0 4.300-2 6.500 0 4.300 2 6.500 0"/><path stroke="#35b4ee" stroke-width="3.600" d="M3 26.500c2.200-2 4.300-2 6.500 0s4.300 2 6.500 0 4.300-2 6.500 0 4.300 2 6.500 0"/></g>`,
  gymnastics: `<g fill="none" ${S}><path stroke="#c2356b" stroke-width="2.800" d="M9.500 3v11M22.500 3v11"/><circle cx="9.500" cy="20.500" r="5.600" stroke="#7e4d1d" stroke-width="4.200"/><circle cx="9.500" cy="20.500" r="5.600" stroke="#e0a25f" stroke-width="2"/><circle cx="22.500" cy="20.500" r="5.600" stroke="#7e4d1d" stroke-width="4.200"/><circle cx="22.500" cy="20.500" r="5.600" stroke="#e0a25f" stroke-width="2"/></g>`,
  athletics: `<g stroke="#5a2a9c" stroke-width="1.500" ${S}><path fill="#8b5cf6" d="M3 10.500c1.800 1.300 4.300 1.500 6 .3 1.300-.9 2-2.300 2.500-3.800l3.500 1c1.500 4 4.500 6.500 8.700 7.500 3.500.8 5.300 2.400 5.300 5.500v1.500H3z"/><path fill="#fff" d="M2.500 21.500H29v1c0 1.700-1 2.700-2.700 2.700H5.200c-1.700 0-2.700-1-2.700-2.700z"/></g><path fill="none" stroke="#fff" stroke-width="1.700" ${S} d="m14.500 13 2.700-2M17 15.300l2.500-2.200M4.500 17.500c4 1.300 8 1 11-.5"/>`,
  chess: `<g fill="#4a5264" stroke="#1d2129" stroke-width="1.500" ${S}><circle cx="16" cy="8" r="4.700"/><path d="M13.300 14h5.400c.2 4 1.300 6.800 3.500 9.500H9.800c2.200-2.700 3.300-5.500 3.500-9.500z"/><path d="M11 12.200h10V15H11zM7.500 23.500h17v5h-17z"/></g><path fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="1.500" ${S} d="M13.700 7.300c.3-1 1-1.600 2-1.800"/>`,
  other: `<g stroke-width="1.400" stroke-linejoin="round"><path fill="#e0303c" stroke="#861520" d="M7 2.500h6.500l4 9-5 3z"/><path fill="#3b7fdb" stroke="#1f4f9c" d="M25 2.500h-6.500l-4 9 5 3z"/><circle cx="16" cy="20.500" r="8.800" fill="#ffc83d" stroke="#a86b00"/></g><path fill="#fff" stroke="#a86b00" stroke-width="1" stroke-linejoin="round" d="m16 15.200 1.600 3.400 3.700.5-2.700 2.500.7 3.700-3.300-1.800-3.300 1.800.7-3.700-2.700-2.500 3.700-.5z"/>`,
};

/** `halo`: a white edge around the whole thing, so it reads on top of streets (styled in app.css). */
export function sportArt(id: SportId, size: number, halo = false): string {
  const art = ART[id] ?? ART.other;
  return `<svg viewBox="${halo ? '-2 -2 36 36' : '0 0 32 32'}" width="${size}" height="${size}" aria-hidden="true">${halo ? `<g class="halo">${art}</g>` : ''}${art}</svg>`;
}
