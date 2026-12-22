import type { SportId } from './types';

/**
 * The things people play with, each in its own colour: a green football, a blue dumbbell, a red
 * glove. Flat shapes without outlines, so they stay calm and clear at 18 px next to a name. Drawn
 * for this project on a 32 × 32 grid; used in map labels, lists, filters and the static pages.
 */
const LINE = 'fill="none" stroke-linecap="round" stroke-linejoin="round"';
const turn = (n: number, d: string) => Array.from({ length: n }, (_, i) => `<g transform="rotate(${(360 / n) * i} 16 16)">${d}</g>`).join('');
const ball = (fill: string) => `<circle cx="16" cy="16" r="13" fill="${fill}"/>`;

const glove = (main: string, dark: string) =>
  `<path fill="${main}" d="M9 22v-1.300C5.700 20 3 17.200 3 13.900 3 11.200 4.900 9.300 7.200 9.300c.5 0 1 .1 1.500.2C9.900 5.600 13.300 3 17.400 3h2C24.900 3 29 7.100 29 12.300c0 4.100-1.700 7-4.700 9.100V22z"/>` +
  `<path d="M8.700 9.500c0 3.300 2 5.300 5.300 5.500" stroke="${dark}" stroke-width="2.200" ${LINE}/><rect x="8.500" y="23.500" width="16.500" height="5.500" rx="2" fill="${dark}"/>`;

const jacket = (cloth: string, fold: string, belt: string) =>
  `<path fill="${cloth}" d="M11 3 4.300 6.200a2 2 0 0 0-1.100 1.500L1.800 16a1 1 0 0 0 .8 1.200l3.600.7a1 1 0 0 0 1.200-.8L8 14v13.500A1.500 1.500 0 0 0 9.500 29h13a1.500 1.500 0 0 0 1.500-1.500V14l.6 3.100a1 1 0 0 0 1.200.8l3.600-.7a1 1 0 0 0 .8-1.200l-1.400-8.300a2 2 0 0 0-1.100-1.500L21 3l-5 6.500z"/>` +
  `<path d="M12 4.500 17.800 16M20 4.500 14.200 16" stroke="${fold}" stroke-width="2.200" ${LINE}/><path fill="${belt}" d="M8 17.500h16v3.600h-5.600l1.500 4.200-2.400.8-1.500-4.300-1.500 4.300-2.400-.8 1.500-4.200H8z"/>`;

const ART: Record<SportId, string> = {
  football:
    `${ball('#1fa355')}<path fill="#fff" d="m16 10.800 5 3.600-1.900 5.900h-6.200L11 14.400z"/>` +
    turn(5, `<path stroke="#fff" stroke-width="1.900" d="M16 11.500V7"/><path fill="#fff" d="M12.300 5.200 16 8l3.700-2.800a11.400 11.400 0 0 0-7.400 0z"/>`),
  basketball: `${ball('#f0832b')}<path stroke="#a84f0c" stroke-width="1.900" ${LINE} d="M16 3.500v25M3.500 16h25M7.300 7c4.600 4.900 4.600 13.100 0 18M24.700 7c-4.600 4.900-4.600 13.100 0 18"/>`,
  volleyball: `${ball('#f7c531')}${turn(3, `<path fill="#2f73dc" d="M16 16c-1.100-4.700.2-9.300 3.900-12.400a13 13 0 0 1 5.300 3.300C21.700 8.700 20 11.600 20.300 15z"/>`)}`,
  tennis: `${ball('#bfd730')}<path stroke="#fff" stroke-width="2.400" ${LINE} d="M7.400 7.200c4.500 4.700 4.500 12.900 0 17.600M24.600 7.200c-4.500 4.700-4.500 12.900 0 17.600"/>`,
  table_tennis: `<g transform="rotate(40 16 16)"><rect x="13.300" y="18" width="5.400" height="13" rx="2.400" fill="#c98a4b"/><path fill="#e5484d" d="M16 .8c6 0 10.200 4.200 10.200 9.700 0 4.400-2.400 7.800-5.700 9.900h-9c-3.300-2.100-5.700-5.500-5.700-9.900C5.800 5 10 .8 16 .8z"/></g><circle cx="26" cy="25.500" r="3.700" fill="#f5a623"/>`,
  handball: `${ball('#16a39b')}${turn(3, `<path stroke="#fff" stroke-width="2" ${LINE} d="M16 16c0-4.500 2-8.500 6.200-11M16 16c-3-2.800-6.900-3.800-10.700-2.900"/>`)}`,
  boxing: glove('#e5484d', '#a92a33'),
  kickboxing: `${glove('#f2682f', '#b23f10')}<path fill="#fff" d="m20 6-6 7h3.700l-1.900 5.800 6.700-7.800h-3.900z"/>`,
  mma: `<path fill="#eeb48a" d="M9 13V6.300a2.500 2.500 0 0 1 4.600-1.300 2.500 2.500 0 0 1 4.400-.4 2.500 2.500 0 0 1 4.400.8 2.500 2.500 0 0 1 4.600 1.400V13z"/><path fill="#5a6377" d="M9 11h18v7.500c0 2-.7 3.500-1.800 5H10.800c-1-1.200-1.700-2.700-1.800-4.300-3.300-.6-5.500-2.700-5.500-5.300 0-2 1.400-3.400 3.200-3.400.8 0 1.600.200 2.300.5z"/><path stroke="#fff" stroke-opacity=".55" stroke-width="1.600" ${LINE} d="M13.500 12v4M18 12v4M22.500 12v4"/><rect x="10" y="24.500" width="16" height="4.500" rx="1.800" fill="#e5484d"/>`,
  wrestling: `<path fill="#e5484d" d="M8.500 3h4.700v5.200c0 2 1.100 3.300 2.800 3.300s2.800-1.300 2.800-3.300V3h4.700v7.200c0 2.700 1.800 4 1.800 7L23.600 29h-5.700L16 22.700 14.100 29H8.400L6.700 17.200c0-3 1.800-4.300 1.800-7z"/><path stroke="#fff" stroke-width="2" ${LINE} d="m10.200 17 .8 8.500M21.800 17l-.8 8.500"/>`,
  judo: jacket('#cfd8e5', '#94a2b8', '#333b4a'),
  karate: jacket('#cfd8e5', '#94a2b8', '#e5484d'),
  taekwondo: jacket('#cfd8e5', '#59647a', '#2f73dc'),
  sambo: jacket('#e5484d', '#a92a33', '#ffd9d6'),
  martial_arts: jacket('#cfd8e5', '#94a2b8', '#f0832b'),
  gym: `<g transform="rotate(-35 16 16)"><rect x="8" y="14.200" width="16" height="3.600" fill="#a9b5c7"/><rect x="0" y="11" width="5" height="10" rx="1.900" fill="#7faaf5"/><rect x="27" y="11" width="5" height="10" rx="1.900" fill="#7faaf5"/><rect x="4" y="6.500" width="6" height="19" rx="2.400" fill="#2f73dc"/><rect x="22" y="6.500" width="6" height="19" rx="2.400" fill="#2f73dc"/></g>`,
  swimming: `<path stroke="#eeb48a" stroke-width="4" ${LINE} d="M6.500 8.500h6.300l4.700 4.200-7.500 4.800"/><circle cx="24" cy="11.500" r="4" fill="#e5484d"/><g stroke-width="3.400" ${LINE}><path stroke="#1689cf" d="M3 20.500c2.200-2 4.300-2 6.500 0s4.300 2 6.500 0 4.300-2 6.500 0 4.300 2 6.500 0"/><path stroke="#5cc0f2" d="M3 26.800c2.200-2 4.300-2 6.500 0s4.300 2 6.500 0 4.300-2 6.500 0 4.300 2 6.500 0"/></g>`,
  gymnastics: `<path stroke="#c94f86" stroke-width="2.800" ${LINE} d="M8.800 3v11.500M23.200 3v11.500"/><g fill="none" stroke="#dc9a4e" stroke-width="3.400"><circle cx="8.800" cy="21.500" r="5.800"/><circle cx="23.200" cy="21.500" r="5.800"/></g>`,
  athletics: `<path fill="#7c5ce0" d="M3 10.200c0-.8.900-1.200 1.500-.8 1.500 1 3.200 1.100 4.700.200 1.200-.8 2-2 2.500-3.300.200-.5.700-.8 1.200-.6l2 .6c.4.100.7.400.8.800 1.500 3.500 4.300 5.800 8.200 6.700 3.300.8 5.100 2.500 5.100 5.500V21H3z"/><path fill="#c9bcf6" d="M3 22.500h26v.7a2.800 2.800 0 0 1-2.800 2.800H5.800A2.800 2.800 0 0 1 3 23.200z"/><path stroke="#fff" stroke-width="1.900" ${LINE} d="m14.800 12.600 2.600-1.900M17.500 15l2.300-1.900"/>`,
  chess: `<path fill="#6a7690" d="M16 3a5.300 5.300 0 0 1 3.600 9.200h.9a1.400 1.400 0 0 1 0 2.800h-1.200c.300 3.600 1.300 6 3.200 8.200H9.500c1.900-2.200 2.900-4.600 3.200-8.200h-1.200a1.400 1.400 0 0 1 0-2.800h.9A5.300 5.300 0 0 1 16 3z"/><rect x="6.800" y="24.300" width="18.400" height="4.700" rx="1.900" fill="#6a7690"/>`,
  // A marked-out ground seen from above: we know it is for sport, not which one.
  other: `<rect x="2.500" y="6" width="27" height="20" rx="4.500" fill="#7d8aa3"/><path stroke="#fff" stroke-width="2" ${LINE} d="M16 7v5M16 20v5"/><circle cx="16" cy="16" r="4" fill="none" stroke="#fff" stroke-width="2"/>`,
};

export function sportArt(id: SportId, size: number): string {
  return `<svg viewBox="0 0 32 32" width="${size}" height="${size}" aria-hidden="true">${ART[id] ?? ART.other}</svg>`;
}
