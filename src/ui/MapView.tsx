import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useMemo, useRef } from 'react';
import Supercluster from 'supercluster';
import { SPORT_BY_ID } from '../core/catalog';
import { BAKU_CENTER } from '../core/geo';
import type { ListedVenue } from '../core/types';
import { useLang } from '../i18n';

export const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
export const tileAttribution = (credit: string) =>
  `<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">${credit}</a>`;


function venueIcon(v: ListedVenue, selected: boolean): L.DivIcon {
  const sport = SPORT_BY_ID[v.sports[0] ?? 'other'];
  const cls = ['pin', `pin--${v.status}`, v.verifiedAt ? 'pin--verified' : '', selected ? 'pin--selected' : '']
    .filter(Boolean)
    .join(' ');
  // Imported, unchecked places are small dots; yours and checked ones are full map pins.
  const small = v.status === 'osm' && !v.verifiedAt;
  const html = `<div class="${cls}" style="--c:${sport.color}"><span>${sport.emoji}</span>${v.verifiedAt ? '<i>✓</i>' : ''}</div>`;
  return small
    ? L.divIcon({ className: 'pin-wrap', html, iconSize: [26, 26], iconAnchor: [13, 13] })
    : L.divIcon({ className: 'pin-wrap', html, iconSize: [38, 46], iconAnchor: [19, 44] });
}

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
  const tiles = useRef<L.TileLayer | null>(null);
  const selectedRef = useRef(selectedId);
  selectedRef.current = selectedId;
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  const index = useMemo(() => {
    const sc = new Supercluster<{ i: number }>({ radius: 48, maxZoom: 15 });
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
    const m = L.map(el.current, { zoomControl: false, attributionControl: true }).setView(BAKU_CENTER, 12);
    L.control.zoom({ position: 'bottomright' }).addTo(m);
    tiles.current = L.tileLayer(TILE_URL, { maxZoom: 19, attribution: tileAttribution(t('osmCredit')) }).addTo(m);
    m.attributionControl.setPrefix(false);
    layer.current = L.layerGroup().addTo(m);
    userLayer.current = L.layerGroup().addTo(m);
    map.current = m;
    return () => {
      m.remove();
      map.current = null;
    };
  }, []);

  // The "© OpenStreetMap contributors" credit follows the interface language.
  useEffect(() => {
    const m = map.current;
    const tl = tiles.current;
    if (!m || !tl) return;
    const text = tileAttribution(t('osmCredit'));
    const old = tl.getAttribution?.();
    if (old === text) return;
    if (old) m.attributionControl.removeAttribution(old);
    tl.options.attribution = text;
    m.attributionControl.addAttribution(text);
  }, [lang, t]);

  // Draw clusters and pins for the visible part of the map.
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    const draw = () => {
      const b = m.getBounds();
      const zoom = Math.round(m.getZoom());
      const clusters = index.getClusters([b.getWest(), b.getSouth(), b.getEast(), b.getNorth()], zoom);
      const group = layer.current!;
      group.clearLayers();
      for (const c of clusters) {
        const [lng, lat] = c.geometry.coordinates as [number, number];
        const props = c.properties as { cluster?: boolean; cluster_id?: number; point_count?: number; i?: number };
        if (props.cluster) {
          const n = props.point_count ?? 0;
          const size = n < 10 ? 34 : n < 50 ? 40 : 48;
          L.marker([lat, lng], {
            icon: L.divIcon({ className: 'pin-wrap', html: `<div class="cluster">${n}</div>`, iconSize: [size, size] }),
            keyboard: false,
          })
            .on('click', () => m.flyTo([lat, lng], Math.min(index.getClusterExpansionZoom(props.cluster_id!), 17)))
            .addTo(group);
        } else {
          const v = venues[props.i!]!;
          L.marker([lat, lng], {
            icon: venueIcon(v, v.id === selectedId),
            title: v.name || SPORT_BY_ID[v.sports[0] ?? 'other'].names[lang],
            zIndexOffset: v.id === selectedId ? 1000 : v.verifiedAt ? 500 : 0,
          })
            .on('click', () => onSelectRef.current(v.id))
            .addTo(group);
        }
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
      m.flyTo(centre, zoom, { duration: 0.6 });
    } else if (!m.getBounds().pad(-0.15).contains([v.lat, v.lng]) || m.getZoom() < 14) {
      m.flyTo([v.lat, v.lng], zoom, { duration: 0.6 });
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
      if (!selectedRef.current) m.flyToBounds(circle.getBounds(), { duration: 0.6, padding: [20, 20] });
    } else if (!selectedRef.current) m.flyTo([userPos.lat, userPos.lng], Math.max(m.getZoom(), 14), { duration: 0.6 });
    // Addresses come from OpenStreetMap, which anyone can edit: show them as text, never HTML.
    const label = document.createElement('span');
    label.textContent = userPos.label ?? t('myLocation');
    L.circleMarker([userPos.lat, userPos.lng], { radius: 8, color: '#fff', weight: 3, fillColor: '#2563eb', fillOpacity: 1 })
      .bindTooltip(label)
      .addTo(g);
  }, [userPos, radiusKm]);

  return <div ref={el} className="map" role="application" aria-label={t('map')} />;
}
