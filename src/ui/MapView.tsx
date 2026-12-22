import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef } from 'react';
import { SPORT_BY_ID } from '../core/catalog';
import { BAKU_CENTER } from '../core/geo';
import { displayName } from '../core/naming';
import { gapAt, layoutPins, type PinLayout } from '../core/pinLayout';
import { sportSvg } from '../core/sportIcons';
import { theme, THEME_EVENT } from '../core/theme';
import type { ListedVenue } from '../core/types';
import { useLang } from '../i18n';
import { addBasemap, type Basemap } from './basemap';
import { UI_ICONS } from './uiIcons';

const CHECK = `<svg viewBox="0 0 24 24" width="10" height="10" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round">${UI_ICONS.check}</svg>`;

function venueIcon(v: ListedVenue, selected: boolean): L.DivIcon {
  const sport = SPORT_BY_ID[v.sports[0] ?? 'other'];
  const cls = ['pin', `pin--${v.status}`, v.verifiedAt ? 'pin--verified' : '', selected ? 'pin--selected' : '']
    .filter(Boolean)
    .join(' ');
  // Round icons for everything; full map pins for places checked in person, drafts and the chosen one.
  const small = v.status !== 'draft' && !v.verifiedAt && !selected;
  const html = `<div class="${cls}${small ? ' pin--small' : ''}" style="--c:${sport.color}"><span>${sportSvg(sport.id, small ? 14 : 20)}</span>${v.verifiedAt ? `<i>${CHECK}</i>` : ''}</div>`;
  return small
    ? L.divIcon({ className: 'pin-wrap', html, iconSize: [26, 26], iconAnchor: [13, 13] })
    : L.divIcon({ className: 'pin-wrap', html, iconSize: [38, 46], iconAnchor: [19, 44] });
}

/** "Reduce motion" is on: jump instead of flying across the city. */
const calm = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

interface Props {
  venues: ListedVenue[];
  selectedId?: string | undefined;
  userPos?: { lat: number; lng: number; label?: string } | undefined;
  radiusKm?: number;
  onSelect: (id: string) => void;
}

export function MapView({ venues, selectedId, userPos, radiusKm = 0, onSelect }: Props) {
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

  const dots = useRef<L.LayerGroup | null>(null);
  const dotRenderer = useRef<L.Canvas | null>(null);

  // Create the map once.
  useEffect(() => {
    if (!el.current || map.current) return;
    const m = L.map(el.current, { zoomControl: false, attributionControl: true, maxZoom: 19 }).setView(BAKU_CENTER, 12);
    L.control.zoom({ position: 'bottomright' }).addTo(m);
    basemap.current = addBasemap(m, lang, t('osmCredit'));
    // Hundreds of dots are one canvas under the icons, not hundreds of elements.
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

  // Icons for the places that have room, dots for the rest (pinLayout.ts). The layout depends only
  // on the zoom, so panning just adds and removes icons at the edges; icons already there stay.
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    let plan: PinLayout = { icons: [], dots: [] };
    let planZoom = NaN;

    const drawDots = () => {
      const group = dots.current!;
      group.clearLayers();
      const radius = planZoom <= 11 ? 3.5 : planZoom <= 13 ? 4.5 : 5.5;
      const ring = theme() === 'dark' ? '#14171c' : '#ffffff';
      for (const v of plan.dots) {
        if (v.id === selectedId) continue;
        const id = v.sports[0] ?? 'other';
        L.circleMarker([v.lat, v.lng], {
          renderer: dotRenderer.current!,
          radius,
          weight: 1.5,
          color: ring,
          fillColor: id === 'other' ? '#8b919d' : SPORT_BY_ID[id].color,
          fillOpacity: 1,
        }).addTo(group);
      }
    };

    const draw = () => {
      const zoom = Math.round(m.getZoom());
      if (zoom !== planZoom) {
        planZoom = zoom;
        plan = layoutPins(venues, (v) => m.project([v.lat, v.lng], zoom), gapAt(zoom));
        drawDots();
      }
      const b = m.getBounds().pad(0.25);
      const group = layer.current!;
      const keep = new Set<string>();
      const chosen = venues.find((v) => v.id === selectedId);
      for (const v of chosen && !plan.icons.includes(chosen) ? [...plan.icons, chosen] : plan.icons) {
        if (!b.contains([v.lat, v.lng])) continue;
        const selected = v.id === selectedId;
        const key = `${v.id}|${v.status}|${v.verifiedAt ? 1 : 0}|${v.sports[0] ?? ''}|${selected ? 1 : 0}`;
        keep.add(key);
        if (markers.current.has(key)) continue;
        const marker = L.marker([v.lat, v.lng], {
          icon: venueIcon(v, selected),
          title: displayName(v, lang),
          zIndexOffset: selected ? 1000 : v.verifiedAt ? 500 : 0,
        })
          .on('click', () => onSelectRef.current(v.id))
          .addTo(group);
        markers.current.set(key, marker);
      }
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
      if (!first) return;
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
  }, [venues, selectedId, lang]);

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

  // Bring the selected venue into view (also once the data arrives, for a shared link). On a
  // phone the details sheet covers the lower ~70% of the map, so the pin goes to the top part.
  const loaded = venues.length > 0;
  useEffect(() => {
    const m = map.current;
    const v = venues.find((x) => x.id === selectedId);
    if (!m || !v) return;
    const phone = window.innerWidth <= 800;
    const zoom = Math.max(m.getZoom(), 16);
    if (phone) {
      const shift = m.getSize().y * 0.36;
      const centre = m.unproject(m.project([v.lat, v.lng], zoom).add([0, shift]), zoom);
      if (calm()) m.setView(centre, zoom);
      else m.flyTo(centre, zoom, { duration: 0.6 });
    } else if (!m.getBounds().pad(-0.15).contains([v.lat, v.lng]) || m.getZoom() < 14) {
      if (calm()) m.setView([v.lat, v.lng], zoom);
      else m.flyTo([v.lat, v.lng], zoom, { duration: 0.6 });
    }
  }, [selectedId, loaded]); // eslint-disable-line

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
    L.circleMarker([userPos.lat, userPos.lng], { radius: 8, color: '#fff', weight: 3, fillColor: '#2563eb', fillOpacity: 1 })
      .bindTooltip(label)
      .addTo(g);
  }, [userPos, radiusKm]);

  return <div ref={el} className="map" role="region" aria-label={t('map')} />;
}
