import L from 'leaflet';
import type { LayerSpecification, Map as MlMap, StyleSpecification } from 'maplibre-gl';
import { theme, THEME_EVENT } from '../core/theme';
import type { Lang } from '../core/types';

/**
 * The map background: OpenFreeMap vector maps (OpenStreetMap data, free, no key). Vector tiles are
 * sharp at every zoom and on every screen, labels follow the interface language, and the dark
 * theme is a real dark map (no CSS filters, which are slow on phones). MapLibre is loaded on
 * demand, so the rest of the page does not wait for it; pins stay plain Leaflet.
 */
const STYLE_URL = 'https://tiles.openfreemap.org/styles/positron';

/**
 * Our own colours for the calm "positron" map: quiet land, clear water and parks, readable street
 * names in both themes, so the pins are what stands out. [layer id pattern, light, dark]
 */
const PAINT: [RegExp, string, string][] = [
  [/^background$/, '#f5f5f4', '#14171c'],
  [/^water$/, '#c7dcea', '#1b2f40'],
  [/^waterway$/, '#b7cfdf', '#23394c'],
  [/^park$|landcover_wood/, '#e3ebdf', '#1a221f'],
  [/landuse_residential/, '#efeff0', '#181b21'],
  [/^building$/, '#e6e6e8', '#1e222a'],
  [/pier/, '#f5f5f4', '#14171c'],
  [/casing$/, '#d8dade', '#0e1014'],
  [/highway_(major|motorway)(_bridge)?_inner|tunnel_motorway_inner/, '#ffffff', '#3b414c'],
  [/highway_(path|minor)|_subtle$/, '#ffffff', '#292e37'],
  [/railway/, '#d6d8dd', '#272c35'],
  [/aeroway/, '#e8e9ec', '#1f232b'],
];

function hasWebGL(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') ?? c.getContext('webgl'));
  } catch {
    return false;
  }
}


export const tileAttribution = (credit: string) =>
  `<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> · ` +
  `<a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">© OpenMapTiles</a> · ` +
  `<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">${credit}</a>`;

/** Place names in the interface language where OpenStreetMap has them, else the local name. */
function recolour(l: LayerSpecification, mode: 'light' | 'dark'): LayerSpecification {
  const dark = mode === 'dark';
  if (l.type === 'symbol') {
    const water = /^water/.test(l.id);
    // The city and towns stay readable; districts and villages step back behind the labels.
    const small = /^label_(other|village)$/.test(l.id);
    const paint = {
      ...l.paint,
      'text-color': water ? (dark ? '#7fa6c4' : '#4a7694') : /^highway/.test(l.id) || small ? (dark ? '#8d94a1' : '#777d89') : dark ? '#e2e5ea' : '#262a32',
      'text-halo-color': dark ? '#14171c' : '#ffffff',
      'text-halo-width': 1.2,
    };
    return { ...l, paint } as LayerSpecification;
  }
  const hit = PAINT.find(([re]) => re.test(l.id));
  if (!hit) return l;
  const color = hit[dark ? 2 : 1];
  const key = l.type === 'background' ? 'background-color' : l.type === 'fill' ? 'fill-color' : l.type === 'line' ? 'line-color' : undefined;
  return key ? ({ ...l, paint: { ...l.paint, [key]: color } } as LayerSpecification) : l;
}

function labelsIn(style: StyleSpecification, lang: Lang, mode: 'light' | 'dark'): StyleSpecification {
  const name = ['coalesce', ['get', `name:${lang}`], ['get', 'name:latin'], ['get', 'name']];
  // The credit is shown once, by Leaflet, in the interface language (tileAttribution).
  const sources = Object.fromEntries(
    Object.entries(style.sources).map(([id, src]) => {
      const { attribution: _drop, ...rest } = src as typeof src & { attribution?: string };
      return [id, rest as typeof src];
    }),
  );
  return {
    ...style,
    sources,
    layers: style.layers.map((l) => recolour(l, mode))
      // Shops, cafes and other points of interest would compete with the sports pins.
      // Dotted district borders across the streets are noise here.
      .filter((l) => !l.id.startsWith('poi') && !l.id.startsWith('boundary'))
      .map((l) => {
        if (l.type !== 'symbol' || !l.layout?.['text-field']) return l;
        if (!JSON.stringify(l.layout['text-field']).includes('name')) return l; // house numbers, road refs
        return { ...l, layout: { ...l.layout, 'text-field': name } } as typeof l;
      }),
  };
}

const styleCache = new Map<string, Promise<StyleSpecification>>();
function loadStyle(url: string): Promise<StyleSpecification> {
  let p = styleCache.get(url);
  if (!p) {
    p = fetch(url).then((r) => {
      if (!r.ok) throw new Error(`map style ${r.status}`);
      return r.json() as Promise<StyleSpecification>;
    });
    p.catch(() => styleCache.delete(url));
    styleCache.set(url, p);
  }
  return p;
}

let libs: Promise<void> | undefined;
/**
 * Starts downloading the map library and the style straight away (called when the app starts),
 * all in parallel, so the map background is ready about when the venue data is.
 */
export function preloadBasemap(): Promise<void> {
  if (!hasWebGL()) return Promise.resolve();
  libs ??= Promise.all([
    import('maplibre-gl'),
    // MapLibre finds its worker next to its own file, which a bundler moves; give it the address.
    import('maplibre-gl/dist/maplibre-gl-worker.mjs?url'),
    import('maplibre-gl/dist/maplibre-gl.css'),
    import('@maplibre/maplibre-gl-leaflet'),
  ]).then(([ml, worker]) => {
    ml.setWorkerUrl(worker.default);
  });
  libs.catch(() => {
    libs = undefined; // try again next time (e.g. was offline)
  });
  void loadStyle(STYLE_URL).catch(() => {});
  return libs;
}

export interface Basemap {
  /** Interface language changed: labels and the credit follow it. */
  setLang(lang: Lang, credit: string): void;
}

/** Adds the background to a Leaflet map and keeps it in step with the theme and language. */
export function addBasemap(m: L.Map, lang: Lang, credit: string): Basemap {
  let attribution = tileAttribution(credit);
  let current = lang;
  let gl: MlMap | undefined;
  let removed = false;
  m.attributionControl.setPrefix(false);
  m.attributionControl.addAttribution(attribution);

  // Every request for a style gets a number; only the newest one may change the map, so a slow
  // answer for an old language or theme can never overwrite a newer one.
  let seq = 0;
  const wanted = () => `${theme()}|${current}`;
  let shown = '';
  const apply = async () => {
    if (!gl) return;
    const mine = ++seq;
    try {
      const style = await loadStyle(STYLE_URL);
      if (removed || mine !== seq || !gl) return;
      const key = wanted();
      if (key === shown) return;
      gl.setStyle(labelsIn(style, current, theme()), { diff: false });
      shown = key;
    } catch {
      // Offline or the map service is down: the pins still work on the plain background.
    }
  };

  void (async () => {
    // No WebGL (switched off, or an old/blocked GPU): keep the plain background, pins still work.
    if (!hasWebGL()) return;
    const [, style] = await Promise.all([preloadBasemap(), loadStyle(STYLE_URL)]);
    if (removed) return;
    const key = wanted();
    // attributionControl: false — our own credit (tileAttribution) is shown instead, once.
    // pixelRatio ≤ 2: a 3× phone screen would redraw 2.25× more pixels on every pinch-zoom frame
    // for no visible gain on a vector map.
    const layer = L.maplibreGL({
      style: labelsIn(style, current, theme()),
      interactive: false,
      attributionControl: false,
      pixelRatio: Math.min(window.devicePixelRatio || 1, 2),
    });
    try {
      layer.addTo(m);
      gl = layer.getMaplibreMap();
    } catch {
      // MapLibre could not start: take the half-added layer off, or zooming would break.
      m.removeLayer(layer);
      return;
    }
    shown = key;
    // The theme or language may have changed while all this was loading.
    if (wanted() !== shown) void apply();
  })().catch(() => {
    // Offline or the map service is down: the pins still work on the plain background.
  });

  const onTheme = () => void apply();
  window.addEventListener(THEME_EVENT, onTheme);
  m.on('unload', () => {
    removed = true;
    window.removeEventListener(THEME_EVENT, onTheme);
  });

  return {
    setLang(next, nextCredit) {
      const text = tileAttribution(nextCredit);
      if (text !== attribution) {
        m.attributionControl.removeAttribution(attribution);
        attribution = text;
        m.attributionControl.addAttribution(text);
      }
      if (next === current) return;
      current = next;
      void apply();
    },
  };
}
