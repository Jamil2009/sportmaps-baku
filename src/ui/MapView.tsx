import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef, useState } from 'react';
import { BAKU_CENTER } from '../core/geo';
import { displayName } from '../core/naming';
import { densityAt, LABEL_H, layoutPins, TAIL, TILE, type PinLayout } from '../core/pinLayout';
import { sportArt } from '../core/sportArt';
import { theme, THEME_EVENT } from '../core/theme';
import type { Lang, ListedVenue } from '../core/types';
import { useLang } from '../i18n';
import { addBasemap, type Basemap } from './basemap';
import { UI_ICONS } from './uiIcons';

const CHECK = `<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round">${UI_ICONS.check}</svg>`;

/** Longest name on a label, in pixels; the rest is cut with "…" (also in app.css). */
const NAME_MAX = 132;
const LABEL_FONT = "600 13px 'Geologica Variable', system-ui, sans-serif";
let ruler: CanvasRenderingContext2D | null | undefined;
const widths = new Map<string, number>();
function nameWidth(name: string): number {
  let w = widths.get(name);
  if (w === undefined) {
    ruler ??= document.createElement('canvas').getContext('2d');
    if (ruler) ruler.font = LABEL_FONT;
    w = Math.min(Math.ceil(ruler?.measureText(name).width ?? name.length * 8) + 1, NAME_MAX);
    widths.set(name, w);
  }
  return w;
}
const labelWidth = (v: ListedVenue, lang: Lang) => 9 + 19 + 6 + nameWidth(displayName(v, lang)) + (v.verifiedAt ? 21 : 0) + 11;

/** A label (the sport and the name) or, without room or name, a tile with the sport alone. */
function pinIcon(v: ListedVenue, lang: Lang, label: boolean): L.DivIcon {
  const box = document.createElement('div');
  box.className = `pin ${label ? 'pin--label' : 'pin--tile'}${v.status === 'draft' ? ' pin--draft' : ''}`;
  box.innerHTML = sportArt(v.sports[0] ?? 'other', label ? 19 : 20);
  if (label) {
    // Names are written by strangers (OpenStreetMap, suggestions): text, never HTML.
    const name = document.createElement('span');
    name.textContent = displayName(v, lang);
    box.append(name);
  }
  if (v.verifiedAt) box.insertAdjacentHTML('beforeend', `<i>${CHECK}</i>`);
  const w = label ? labelWidth(v, lang) : TILE;
  const h = label ? LABEL_H : TILE;
  return L.divIcon({ className: 'pin-wrap', html: box, iconSize: [w, h], iconAnchor: [w / 2, h + TAIL] });
}

/** "Reduce motion" is on: jump instead of flying across the city. */
const calm = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

interface Props {
  venues: ListedVenue[];
  selectedId?: string | undefined;
  /** What covers the lower part of a phone's map: the card of the chosen place, or its whole page. */
  cover?: 'card' | 'page' | undefined;
  userPos?: { lat: number; lng: number; label?: string } | undefined;
  radiusKm?: number;
  onSelect: (id: string) => void;
  /** A tap on the empty map. */
  onClear?: () => void;
}

export function MapView({ venues, selectedId, cover, userPos, radiusKm = 0, onSelect, onClear }: Props) {
  const { t, lang } = useLang();
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const userLayer = useRef<L.LayerGroup | null>(null);
  const basemap = useRef<Basemap | null>(null);
  // Markers on the map, by a key that changes when their look changes; reused between redraws.
  const markers = useRef(new Map<string, L.Marker>());
  const selectedRef = useRef(selectedId);
  selectedRef.current = selectedId;
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const onClearRef = useRef(onClear);
  onClearRef.current = onClear;

  const dots = useRef<L.LayerGroup | null>(null);
  const dotRenderer = useRef<L.Canvas | null>(null);

  // Create the map once.
  useEffect(() => {
    if (!el.current || map.current) return;
    const m = L.map(el.current, { zoomControl: false, attributionControl: true, maxZoom: 19 }).setView(BAKU_CENTER, 12);
    L.control.zoom({ position: 'bottomright' }).addTo(m);
    basemap.current = addBasemap(m, lang, t('osmCredit'));
    // Hundreds of dots are one canvas under the labels, not hundreds of elements.
    m.createPane('dots').style.zIndex = '390';
    dotRenderer.current = L.canvas({ pane: 'dots', padding: 0.5, tolerance: 6 });
    dots.current = L.layerGroup().addTo(m);
    layer.current = L.layerGroup().addTo(m);
    userLayer.current = L.layerGroup().addTo(m);
    map.current = m;
    return () => {
      m.remove();
      map.current = null;
      markers.current.clear();
    };
  }, []);

  // Map labels and the "© OpenStreetMap contributors" credit follow the interface language.
  useEffect(() => {
    basemap.current?.setLang(lang, t('osmCredit'));
  }, [lang, t]);

  // A new language changes the pins' titles: start the markers afresh. (A new set of venues does
  // not: pins that stay are reused, the rest are removed in draw.)
  useEffect(() => {
    layer.current?.clearLayers();
    markers.current.clear();
  }, [lang]);

  // Labels are measured with the app's font: lay them out again once it has loaded.
  const [fontReady, setFontReady] = useState(() => document.fonts?.check?.(LABEL_FONT) ?? true);
  useEffect(() => {
    if (fontReady) return;
    let live = true;
    void document.fonts.load(LABEL_FONT, 'Aəя').then(() => {
      if (!live) return;
      widths.clear();
      layer.current?.clearLayers();
      markers.current.clear();
      setFontReady(true);
    });
    return () => {
      live = false;
    };
  }, []); // eslint-disable-line

  // Labels where there is room, the sport alone or a dot elsewhere (pinLayout.ts). The layout
  // depends only on the zoom, so panning just adds and removes markers at the edges.
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    let plan: PinLayout = { labels: [], tiles: [], dots: [] };
    let planZoom = NaN;

    const drawDots = () => {
      const group = dots.current!;
      group.clearLayers();
      const dark = theme() === 'dark';
      for (const v of plan.dots)
        L.circleMarker([v.lat, v.lng], {
          renderer: dotRenderer.current!,
          radius: planZoom <= 11 ? 3.5 : planZoom <= 13 ? 4 : 5,
          weight: 1.5,
          color: dark ? '#14171c' : '#ffffff',
          fillColor: dark ? '#7d8698' : '#8e97a8',
          fillOpacity: 1,
        }).addTo(group);
    };

    const draw = () => {
      const zoom = Math.round(m.getZoom());
      if (zoom !== planZoom) {
        planZoom = zoom;
        plan = layoutPins(venues, (v) => m.project([v.lat, v.lng], zoom), (v) => labelWidth(v, lang), densityAt(zoom));
        drawDots();
      }
      const b = m.getBounds().pad(0.25);
      const group = layer.current!;
      const keep = new Set<string>();
      const show = (v: ListedVenue, label: boolean) => {
        const selected = v.id === selectedId;
        if (!selected && !b.contains([v.lat, v.lng])) return;
        const key = `${v.id}|${label ? 1 : 0}|${v.name}|${v.status}|${v.verifiedAt ? 1 : 0}|${v.sports[0] ?? ''}`;
        keep.add(key);
        let marker = markers.current.get(key);
        if (!marker) {
          marker = L.marker([v.lat, v.lng], { icon: pinIcon(v, lang, label), title: displayName(v, lang), riseOnHover: true })
            .on('click', () => onSelectRef.current(v.id))
            // Leaflet turns Enter into a click only for popups.
            .on('keypress', (e) => (e as L.LeafletKeyboardEvent).originalEvent.key === 'Enter' && onSelectRef.current(v.id))
            .addTo(group);
          markers.current.set(key, marker);
        }
        marker.setZIndexOffset(selected ? 2000 : v.verifiedAt ? 500 : 0);
        marker.getElement()?.classList.toggle('is-on', selected);
      };
      // The chosen place always has its label, even where there was only room for a dot.
      const chosen = venues.find((v) => v.id === selectedId);
      for (const v of plan.labels) if (v !== chosen) show(v, true);
      for (const v of plan.tiles) if (v !== chosen) show(v, false);
      if (chosen) show(chosen, true);
      for (const [key, marker] of markers.current) {
        if (keep.has(key)) continue;
        group.removeLayer(marker);
        markers.current.delete(key);
      }
    };

    // A dot is smaller than a fingertip: take the nearest one, and if several are under the finger
    // come closer first instead of guessing.
    const onTap = (e: L.LeafletMouseEvent) => {
      const at = m.latLngToContainerPoint(e.latlng);
      const under = plan.dots
        .map((v) => ({ v, d: m.latLngToContainerPoint([v.lat, v.lng]).distanceTo(at) }))
        .filter(({ d }) => d <= 16)
        .sort((x, y) => x.d - y.d);
      const first = under[0];
      if (!first) return onClearRef.current?.();
      if (under.length === 1 || m.getZoom() >= 16) return onSelectRef.current(first.v.id);
      const z = Math.min(m.getZoom() + 2, 17);
      if (calm()) m.setView([first.v.lat, first.v.lng], z);
      else m.flyTo([first.v.lat, first.v.lng], z, { duration: 0.5 });
    };

    draw();
    m.on('moveend', draw);
    m.on('click', onTap);
    window.addEventListener(THEME_EVENT, drawDots);
    return () => {
      m.off('moveend', draw);
      m.off('click', onTap);
      window.removeEventListener(THEME_EVENT, drawDots);
    };
  }, [venues, selectedId, lang, fontReady]);

  // A filter that leaves nothing on the screen would look like "no results": show where they are.
  const shownCount = useRef(venues.length);
  useEffect(() => {
    const m = map.current;
    const fewer = venues.length < shownCount.current;
    shownCount.current = venues.length;
    if (!m || !fewer || !venues.length || selectedRef.current) return;
    if (venues.some((v) => m.getBounds().contains([v.lat, v.lng]))) return;
    const phone = window.innerWidth <= 800;
    const to = L.latLngBounds(venues.map((v) => [v.lat, v.lng]));
    const options = { paddingTopLeft: [40, phone ? 130 : 40] as [number, number], paddingBottomRight: [40, phone ? 90 : 40] as [number, number], maxZoom: 15 };
    if (calm()) m.fitBounds(to, options);
    else m.flyToBounds(to, { ...options, duration: 0.6 });
  }, [venues]);

  // Bring the selected venue into view (also once the data arrives, for a shared link).
  const loaded = venues.length > 0;
  const lastCover = useRef<Props['cover']>(undefined);
  // Where the map was when the page opened from a card: closing the page brings that view back.
  const beforePage = useRef<L.LatLng | undefined>(undefined);
  useEffect(() => {
    const m = map.current;
    const v = venues.find((x) => x.id === selectedId);
    const before = lastCover.current;
    lastCover.current = v ? cover : undefined;
    if (!m || !v) return;
    const at = L.latLng(v.lat, v.lng);
    const size = m.getSize();
    if (cover === 'card') {
      const view = before === 'page' && beforePage.current;
      beforePage.current = undefined;
      if (view) return void m.panTo(view, calm() ? { animate: false } : { duration: 0.35 });
      // Swiping cards moves the map only as far as needed, and never changes the zoom.
      const p = m.latLngToContainerPoint(at);
      const x = Math.min(Math.max(p.x, 86), size.x - 86);
      const y = Math.min(Math.max(p.y, 176), size.y - 200);
      if (x !== p.x || y !== p.y) m.panBy([p.x - x, p.y - y], calm() ? { animate: false } : { duration: 0.35, easeLinearity: 0.4 });
      return;
    }
    // Coming from the card the visitor already knows where they are: keep the zoom.
    const zoom = before === 'card' ? m.getZoom() : Math.max(m.getZoom(), 16);
    if (cover === 'page') {
      if (before === 'card') beforePage.current = m.getCenter();
      // The page covers the lower ~70% of the map, so the pin goes to the top part.
      const centre = m.unproject(m.project(at, zoom).add([0, size.y * 0.36]), zoom);
      if (calm()) m.setView(centre, zoom);
      else if (zoom === m.getZoom()) m.panTo(centre, { duration: 0.35 });
      else m.flyTo(centre, zoom, { duration: 0.6 });
    } else if (!m.getBounds().pad(-0.15).contains(at) || m.getZoom() < 14) {
      if (calm()) m.setView(at, zoom);
      else m.flyTo(at, zoom, { duration: 0.6 });
    }
  }, [selectedId, cover, loaded]); // eslint-disable-line

  useEffect(() => {
    const m = map.current;
    const g = userLayer.current;
    if (!m || !g) return;
    g.clearLayers();
    if (!userPos) return;
    if (radiusKm) {
      const circle = L.circle([userPos.lat, userPos.lng], {
        radius: radiusKm * 1000,
        color: '#2563eb',
        weight: 1.5,
        fillOpacity: 0.06,
        interactive: false,
      }).addTo(g);
      // An open venue keeps the map: the user came for that place, not for their own position.
      if (!selectedRef.current)
        calm()
          ? m.fitBounds(circle.getBounds(), { padding: [20, 20] })
          : m.flyToBounds(circle.getBounds(), { duration: 0.6, padding: [20, 20] });
    } else if (!selectedRef.current) {
      const z = Math.max(m.getZoom(), 14);
      if (calm()) m.setView([userPos.lat, userPos.lng], z);
      else m.flyTo([userPos.lat, userPos.lng], z, { duration: 0.6 });
    }
    // Addresses come from OpenStreetMap, which anyone can edit: show them as text, never HTML.
    const label = document.createElement('span');
    label.textContent = userPos.label ?? t('myLocation');
    L.circleMarker([userPos.lat, userPos.lng], { radius: 20, stroke: false, fillColor: '#2563eb', fillOpacity: 0.18, interactive: false }).addTo(g);
    L.circleMarker([userPos.lat, userPos.lng], { radius: 8, color: '#fff', weight: 3, fillColor: '#2563eb', fillOpacity: 1 })
      .bindTooltip(label)
      .addTo(g);
  }, [userPos, radiusKm]);

  return <div ref={el} className="map" role="region" aria-label={t('map')} />;
}
