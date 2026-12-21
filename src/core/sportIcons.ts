/**
 * Sport icons: one simple line icon per sport (24×24, drawn with currentColor), the same on every
 * phone and computer, unlike emoji. Most come from Tabler Icons (MIT licence, © Paweł Kuna,
 * https://tabler.io/icons); boxing, kickboxing, MMA, wrestling, judo and karate are drawn for this
 * app in the same style. Plain strings, so they work in React, in map pins and in the static pages.
 */
import type { SportId } from './types';

export const SPORT_ICONS: Record<SportId, string> = {
  football: "<path d=\"M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0\" /><path d=\"M12 7l4.76 3.45l-1.76 5.55h-6l-1.76 -5.55l4.76 -3.45\" /><path d=\"M12 7v-4m3 13l2.5 3m-.74 -8.55l3.74 -1.45m-11.44 7.05l-2.56 2.95m.74 -8.55l-3.74 -1.45\" />",
  basketball: "<path d=\"M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0\" /><path d=\"M5.65 5.65l12.7 12.7\" /><path d=\"M5.65 18.35l12.7 -12.7\" /><path d=\"M12 3a9 9 0 0 0 9 9\" /><path d=\"M3 12a9 9 0 0 1 9 9\" />",
  volleyball: "<path d=\"M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0\" /><path d=\"M12 12a8 8 0 0 0 8 4\" /><path d=\"M7.5 13.5a12 12 0 0 0 8.5 6.5\" /><path d=\"M12 12a8 8 0 0 0 -7.464 4.928\" /><path d=\"M12.951 7.353a12 12 0 0 0 -9.88 4.111\" /><path d=\"M12 12a8 8 0 0 0 -.536 -8.928\" /><path d=\"M15.549 15.147a12 12 0 0 0 1.38 -10.611\" />",
  tennis: "<path d=\"M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0\" /><path d=\"M6 5.3a9 9 0 0 1 0 13.4\" /><path d=\"M18 5.3a9 9 0 0 0 0 13.4\" />",
  table_tennis: "<path d=\"M12.718 20.713a7.64 7.64 0 0 1 -7.48 -12.755l.72 -.72a7.643 7.643 0 0 1 9.105 -1.283l2.387 -2.345a2.08 2.08 0 0 1 3.057 2.815l-.116 .126l-2.346 2.387a7.644 7.644 0 0 1 -1.052 8.864\" /><path d=\"M11 18a3 3 0 1 0 6 0a3 3 0 1 0 -6 0\" /><path d=\"M9.3 5.3l9.4 9.4\" />",
  boxing: "<path d=\"M8 15V7.5A4.5 4.5 0 0 1 12.5 3h.5a6 6 0 0 1 6 6v1.5a4.5 4.5 0 0 1-4.5 4.5z\"/><path d=\"M8 9.5H6.5A2.5 2.5 0 0 0 4 12v0a3 3 0 0 0 3 3h1\"/><path d=\"M8 15h7v5a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1z\"/><path d=\"M8 18h7\"/>",
  mma: "<path d=\"M3 9.101v5.798c0 .53 .211 1.039 .586 1.415l4.1 4.1c.375 .375 .884 .586 1.415 .586h5.799c.53 0 1.039 -.211 1.414 -.586l4.1 -4.1c.375 -.375 .586 -.884 .586 -1.415v-5.798c0 -.53 -.211 -1.039 -.586 -1.415l-4.1 -4.1c-.375 -.375 -.884 -.586 -1.414 -.586l-5.799 0c-.53 0 -1.039 .211 -1.415 .586l-4.1 4.1c-.375 .375 -.586 .884 -.586 1.415\" /><g transform=\"translate(5.4 5.2) scale(.56)\" stroke-width=\"3.4\"><path d=\"M8 15V7.5A4.5 4.5 0 0 1 12.5 3h.5a6 6 0 0 1 6 6v1.5a4.5 4.5 0 0 1-4.5 4.5z\"/><path d=\"M8 9.5H6.5A2.5 2.5 0 0 0 4 12v0a3 3 0 0 0 3 3h1\"/><path d=\"M8 15h7v5a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1z\"/><path d=\"M8 18h7\"/></g>",
  kickboxing: "<g transform=\"translate(-2.5 0)\"><path d=\"M8 15V7.5A4.5 4.5 0 0 1 12.5 3h.5a6 6 0 0 1 6 6v1.5a4.5 4.5 0 0 1-4.5 4.5z\"/><path d=\"M8 9.5H6.5A2.5 2.5 0 0 0 4 12v0a3 3 0 0 0 3 3h1\"/><path d=\"M8 15h7v5a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1z\"/><path d=\"M8 18h7\"/></g><path d=\"M18.5 7h3\"/><path d=\"M19 11h3\"/><path d=\"M18.5 15h3\"/>",
  wrestling: "<circle cx=\"8\" cy=\"5\" r=\"2\"/><circle cx=\"16\" cy=\"5\" r=\"2\"/><path d=\"M8 7.5C6.5 10 6 13 7 15l-2 6\"/><path d=\"M16 7.5c1.5 2.5 2 5.5 1 7.5l2 6\"/><path d=\"M7 15l3 6\"/><path d=\"M17 15l-3 6\"/><path d=\"M7.2 10.5c2.6 2 7 2 9.6 0\"/>",
  judo: "<path d=\"M8.5 3L12 8.5 15.5 3\"/><path d=\"M8.5 3H6.5L3 8.5 5.5 10.5 7 8.5V21h10V8.5l1.5 2 2.5-2L17.5 3h-2\"/><path d=\"M7 14h10\"/><path d=\"M11 14l-1.2 4\"/><path d=\"M13 14l1.2 4\"/>",
  sambo: "<path d=\"M8 11v-3.5a1.5 1.5 0 0 1 3 0v2.5\" /><path d=\"M11 9.5v-3a1.5 1.5 0 0 1 3 0v3.5\" /><path d=\"M14 7.5a1.5 1.5 0 0 1 3 0v2.5\" /><path d=\"M17 9.5a1.5 1.5 0 0 1 3 0v4.5a6 6 0 0 1 -6 6h-2h.208a6 6 0 0 1 -5.012 -2.7l-.196 -.3c-.312 -.479 -1.407 -2.388 -3.286 -5.728a1.5 1.5 0 0 1 .536 -2.022a1.867 1.867 0 0 1 2.28 .28l1.47 1.47\" />",
  taekwondo: "<path d=\"M3 9l4.5 1l3 2.5\" /><path d=\"M13 21v-8l3 -5.5\" /><path d=\"M8 4.5l4 2l4 1l4 3.5l-2 3.5\" /><path d=\"M15.007 5a2 2 0 1 0 4 0a2 2 0 1 0 -4 0\" />",
  karate: "<path d=\"M7 10V8.5a1.5 1.5 0 0 1 3 0V8a1.5 1.5 0 0 1 3 0v.5a1.5 1.5 0 0 1 3 0V10a1.5 1.5 0 0 1 3 0v4a7 7 0 0 1-7 7h-1a5 5 0 0 1-5-5v-3a3 3 0 0 1 3-3h3a1.5 1.5 0 0 1 0 3H8\"/>",
  martial_arts: "<path d=\"M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0\" /><path d=\"M12 3a4.5 4.5 0 0 0 0 9a4.5 4.5 0 0 1 0 9\" /><path d=\"M11.5 7.5a.5 .5 0 1 0 1 0a.5 .5 0 1 0 -1 0\" fill=\"currentColor\" /><path d=\"M11.5 16.5a.5 .5 0 1 0 1 0a.5 .5 0 1 0 -1 0\" fill=\"currentColor\" />",
  gym: "<path d=\"M2 12h1\" /><path d=\"M6 8h-2a1 1 0 0 0 -1 1v6a1 1 0 0 0 1 1h2\" /><path d=\"M6 7v10a1 1 0 0 0 1 1h1a1 1 0 0 0 1 -1v-10a1 1 0 0 0 -1 -1h-1a1 1 0 0 0 -1 1\" /><path d=\"M9 12h6\" /><path d=\"M15 7v10a1 1 0 0 0 1 1h1a1 1 0 0 0 1 -1v-10a1 1 0 0 0 -1 -1h-1a1 1 0 0 0 -1 1\" /><path d=\"M18 8h2a1 1 0 0 1 1 1v6a1 1 0 0 1 -1 1h-2\" /><path d=\"M22 12h-1\" />",
  swimming: "<path d=\"M14 8a2 2 0 1 0 4 0a2 2 0 1 0 -4 0\" /><path d=\"M6 11l4 -2l3.5 3l-1.5 2\" /><path d=\"M3 16.75a2.4 2.4 0 0 0 1 .25a2.4 2.4 0 0 0 2 -1a2.4 2.4 0 0 1 2 -1a2.4 2.4 0 0 1 2 1a2.4 2.4 0 0 0 2 1a2.4 2.4 0 0 0 2 -1a2.4 2.4 0 0 1 2 -1a2.4 2.4 0 0 1 2 1a2.4 2.4 0 0 0 2 1a2.4 2.4 0 0 0 1 -.25\" />",
  gymnastics: "<path d=\"M5 7a2 2 0 1 0 4 0a2 2 0 1 0 -4 0\" /><path d=\"M13 21l1 -9l7 -6\" /><path d=\"M3 11h6l5 1\" /><path d=\"M11.5 8.5l4.5 -3.5\" />",
  athletics: "<path d=\"M11.007 5a2 2 0 1 0 4 0a2 2 0 1 0 -4 0\" /><path d=\"M4 17l5 1l.75 -1.5\" /><path d=\"M15 21v-4l-4 -3l1 -6\" /><path d=\"M7 12v-3l5 -1l3 3l3 1\" />",
  handball: "<path d=\"M13 21l3.5 -2l-4.5 -4l2 -4.5\" /><path d=\"M5 7l4 3l5 .5l4 2.5l2.5 3\" /><path d=\"M4 20l5 -1l1.5 -2\" /><path d=\"M13.007 8a2 2 0 1 0 4 0a2 2 0 1 0 -4 0\" /><path d=\"M6.007 3.5a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0 -3 0\" />",
  chess: "<path d=\"M8 16l-1.447 .724a1 1 0 0 0 -.553 .894v2.382h12v-2.382a1 1 0 0 0 -.553 -.894l-1.447 -.724h-8\" /><path d=\"M9 3l1 3l-3.491 2.148a1 1 0 0 0 .524 1.852h2.967l-2.073 6h7.961l.112 -5c0 -3 -1.09 -5.983 -4 -7c-1.94 -.678 -2.94 -1.011 -3 -1\" />",
  other: "<path d=\"M6 9a6 6 0 1 0 12 0a6 6 0 1 0 -12 0\" /><path d=\"M12 15l3.4 5.89l1.598 -3.233l3.598 .232l-3.4 -5.889\" /><path d=\"M6.802 12l-3.4 5.89l3.598 -.233l1.598 3.232l3.4 -5.889\" />",
};

/** The icon as an <svg> element string; it takes the colour of the text around it. */
export const sportSvg = (id: SportId, size = 24): string =>
  `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${SPORT_ICONS[id] ?? SPORT_ICONS.other}</svg>`;
