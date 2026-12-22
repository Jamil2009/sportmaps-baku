import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useMemo, useRef } from 'react';
import Supercluster from 'supercluster';
import { SPORT_BY_ID } from '../core/catalog';
import { displayName, hasOwnName } from '../core/naming';
import { sportSvg } from '../core/sportIcons';
import { UI_ICONS } from './uiIcons';

const CHECK = `<svg viewBox="0 0 24 24" width="10" height="10" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round">${UI_ICONS.check}</svg>`;
import { BAKU_CENTER } from '../core/geo';
import type { ListedVenue } from '../core/types';
import { useLang } from '../i18n';

import { addBasemap, type Basemap } from './basemap';

function venueIcon(v: ListedVenue, selected: boolean): L.DivIcon {
  const sport = SPORT_BY_ID[v.sports[0] ?? 'other'];
  const cls = ['pin', `pin--${v.status}`, v.verifiedAt ? 'pin--verified' : '', selected ? 'pin--selected' : '']
    .filter(Boolean)
    .join(' ');
  // Imported, unchecked places are small dots; yours and checked ones are full map pins.
  const small = v.status === 'osm' && !v.verifiedAt && !selected;
  // A nameless ground of unknown sport says nothing yet: a plain dot, so the known places stand out.
  const dot = small && v.sports[0] === 'other' && !hasOwnName(v);
  const html = dot
    ? '<div class="pin-dot"></div>'
    : `<div class="${cls}${small ? ' pin--small' : ''}" style="--c:${sport.color}"><span>${sportSvg(sport.id, small ? 14 : 20)}</span>${v.verifiedAt ? `<i>${CHECK}</i>` : ''}</div>`;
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

  // Bumped with every new cluster index: clusters from an older one are never reused.
  const generation = useRef(0);
  const index = useMemo(() => {
    generation.current += 1;
    // A wider radius keeps the city view readable: fewer, larger clusters instead of dozens of dots.
    const sc = new Supercluster<{ i: number }>({ radius: 80, maxZoom: 15 });
    sc.load(
      venues.map((v, i) => ({
        type: 'Feature' as const,
        properties: { i },
        geometry: { type: 'Point' as const, coordinates: [v.lng, v.lat] },
      })),
    );
    return sc;
  }, [venues]);

  // Create the map once.
  useEffect(() => {
    if (!el.current || map.current) return;
    const m = L.map(el.current, { zoomControl: false, attributionControl: true, maxZoom: 19 }).setView(BAKU_CENTER, 12);
    L.control.zoom({ position: 'bottomright' }).addTo(m);
    basemap.current = addBasemap(m, lang, t('osmCredit'));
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

  // Draw clusters and pins for the visible part of the map. Markers that are already there stay
  // (no flicker, much less work while panning); only the ones that appear or change are made.
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    const draw = () => {
      const b = m.getBounds().pad(0.25);
      const zoom = Math.round(m.getZoom());
      const clusters = index.getClusters([b.getWest(), b.getSouth(), b.getEast(), b.getNorth()], zoom);
      const group = layer.current!;
      const keep = new Set<string>();
      for (const c of clusters) {
        const [lng, lat] = c.geometry.coordinates as [number, number];
        const props = c.properties as { cluster?: boolean; cluster_id?: number; point_count?: number; i?: number };
        if (props.cluster) {
          const n = props.point_count ?? 0;
          const key = `c${generation.current}:${props.cluster_id}:${n}`;
          keep.add(key);
          if (markers.current.has(key)) continue;
          const size = n < 10 ? 36 : n < 50 ? 44 : n < 150 ? 52 : 60;
          const tier = n < 10 ? 's' : n < 50 ? 'm' : 'l';
          const marker = L.marker([lat, lng], {
            icon: L.divIcon({ className: 'pin-wrap', html: `<div class="cluster cluster--${tier}">${n}</div>`, iconSize: [size, size] }),
            keyboard: false,
          })
            .on('click', () => {
              const z = Math.min(index.getClusterExpansionZoom(props.cluster_id!), 17);
              if (calm()) m.setView([lat, lng], z);
              else m.flyTo([lat, lng], z, { duration: 0.5 });
            })
            .addTo(group);
          markers.current.set(key, marker);
        } else {
          const v = venues[props.i!]!;
          const selected = v.id === selectedId;
          const key = `v${v.id}|${v.status}|${v.verifiedAt ? 1 : 0}|${v.sports[0] ?? ''}|${selected ? 1 : 0}`;
          keep.add(key);
          if (markers.current.has(key)) continue;
          const marker = L.marker([lat, lng], {
            icon: venueIcon(v, selected),
            title: displayName(v, lang),
            zIndexOffset: selected ? 1000 : v.verifiedAt ? 500 : 0,
          })
            .on('click', () => onSelectRef.current(v.id))
            .addTo(group);
          markers.current.set(key, marker);
        }
      }
      for (const [key, marker] of markers.current) {
        if (keep.has(key)) continue;
        group.removeLayer(marker);
        markers.current.delete(key);
      }
    };
    draw();
    m.on('moveend', draw);
    return () => {
      m.off('moveend', draw);
    };
  }, [index, venues, selectedId, lang]);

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
