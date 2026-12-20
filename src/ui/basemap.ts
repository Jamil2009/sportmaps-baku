import L from 'leaflet';
import type { Map as MlMap, StyleSpecification } from 'maplibre-gl';
import type { Lang } from '../core/types';

/**
 * The map background: OpenFreeMap vector maps (OpenStreetMap data, free, no key). Vector tiles are
 * sharp at every zoom and on every screen, labels follow the interface language, and the dark
 * theme is a real dark map (no CSS filters, which are slow on phones). MapLibre is loaded on
 * demand, so the rest of the page does not wait for it; pins and clusters stay plain Leaflet.
 */
const STYLES = {
  light: 'https://tiles.openfreemap.org/styles/liberty',
  dark: 'https://tiles.openfreemap.org/styles/dark',
} as const;

function hasWebGL(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') ?? c.getContext('webgl'));
  } catch {
    return false;
  }
}

const darkQuery = () => window.matchMedia?.('(prefers-color-scheme: dark)');
const theme = () => (darkQuery()?.matches ? 'dark' : 'light');

export const tileAttribution = (credit: string) =>
  `<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> · ` +
  `<a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">© OpenMapTiles</a> · ` +
  `<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">${credit}</a>`;

/** Place names in the interface language where OpenStreetMap has them, else the local name. */
function labelsIn(style: StyleSpecification, lang: Lang): StyleSpecification {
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
    layers: style.layers
      // Shops, cafes and other points of interest would compete with the sports pins.
      .filter((l) => !l.id.startsWith('poi'))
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
  void loadStyle(STYLES[theme()]).catch(() => {});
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
      const style = await loadStyle(STYLES[theme()]);
      if (removed || mine !== seq || !gl) return;
      const key = wanted();
      if (key === shown) return;
      gl.setStyle(labelsIn(style, current), { diff: false });
      shown = key;
    } catch {
      // Offline or the map service is down: the pins still work on the plain background.
    }
  };

  void (async () => {
    // No WebGL (switched off, or an old/blocked GPU): keep the plain background, pins still work.
    if (!hasWebGL()) return;
    const [, style] = await Promise.all([preloadBasemap(), loadStyle(STYLES[theme()])]);
    if (removed) return;
    const key = wanted();
    // attributionControl: false — our own credit (tileAttribution) is shown instead, once.
    // pixelRatio ≤ 2: a 3× phone screen would redraw 2.25× more pixels on every pinch-zoom frame
    // for no visible gain on a vector map.
    const layer = L.maplibreGL({
      style: labelsIn(style, current),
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

  const q = darkQuery();
  const onTheme = () => void apply();
  q?.addEventListener?.('change', onTheme);
  m.on('unload', () => {
    removed = true;
    q?.removeEventListener?.('change', onTheme);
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
