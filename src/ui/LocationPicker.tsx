import L from 'leaflet';
import { useEffect, useRef, useState } from 'react';
import { BAKU_CENTER, inBaku } from '../core/geo';
import { useLang } from '../i18n';
import { UiIcon } from './bits';
import { addBasemap, type Basemap } from './basemap';

export type LatLng = { lat: number; lng: number };

interface Props {
  value: LatLng | undefined;
  onChange: (p: LatLng) => void;
  photoGps?: LatLng | undefined;
  autoLocate: boolean;
}

const pinIcon = L.divIcon({ className: 'pin-wrap', html: '<div class="drop-pin"></div>', iconSize: [30, 42], iconAnchor: [15, 42] });

export function LocationPicker({ value, onChange, photoGps, autoLocate }: Props) {
  const { t, lang } = useLang();
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const marker = useRef<L.Marker | null>(null);
  const basemap = useRef<Basemap | null>(null);
  const change = useRef(onChange);
  change.current = onChange;
  const [status, setStatus] = useState<'idle' | 'locating' | 'denied'>('idle');
  const [accuracy, setAccuracy] = useState<number>();

  useEffect(() => {
    if (!el.current || map.current) return;
    const m = L.map(el.current, { zoomControl: true, maxZoom: 19 }).setView(value ? [value.lat, value.lng] : BAKU_CENTER, value ? 17 : 12);
    basemap.current = addBasemap(m, lang, t('osmCredit'));
    m.on('click', (e: L.LeafletMouseEvent) => change.current({ lat: e.latlng.lat, lng: e.latlng.lng }));
    map.current = m;
    return () => {
      m.remove();
      map.current = null;
      marker.current = null;
      basemap.current = null;
    };
    // The map is created once; later value changes move the marker below.
  }, []); // eslint-disable-line

  useEffect(() => {
    basemap.current?.setLang(lang, t('osmCredit'));
  }, [lang, t]);

  useEffect(() => {
    const m = map.current;
    if (!m || !value) return;
    if (!marker.current) {
      marker.current = L.marker([value.lat, value.lng], { draggable: true, icon: pinIcon, autoPan: true })
        .on('dragend', () => {
          const p = marker.current!.getLatLng();
          change.current({ lat: p.lat, lng: p.lng });
        })
        .addTo(m);
    } else marker.current.setLatLng([value.lat, value.lng]);
    if (!m.getBounds().pad(-0.2).contains([value.lat, value.lng]) || m.getZoom() < 15)
      m.setView([value.lat, value.lng], Math.max(m.getZoom(), 17));
  }, [value]);

  // The GPS watch is stopped when it is accurate enough, after 12 s, or when the form closes.
  const watchRef = useRef<{ watch: number; timer: ReturnType<typeof setTimeout> } | null>(null);
  const stopWatch = () => {
    if (!watchRef.current) return;
    navigator.geolocation.clearWatch(watchRef.current.watch);
    clearTimeout(watchRef.current.timer);
    watchRef.current = null;
  };
  useEffect(() => stopWatch, []);

  const locate = () => {
    if (!navigator.geolocation) return setStatus('denied');
    stopWatch();
    setStatus('locating');
    let best: GeolocationPosition | undefined;
    const stop = () => {
      stopWatch();
      setStatus('idle');
    };
    // Watch for a few seconds and keep the most accurate fix: the first one is often coarse.
    const watch = navigator.geolocation.watchPosition(
      (pos) => {
        if (best && pos.coords.accuracy >= best.coords.accuracy) return;
        best = pos;
        setAccuracy(Math.round(pos.coords.accuracy));
        change.current({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        if (pos.coords.accuracy <= 15) stop();
      },
      () => {
        stop();
        if (!best) setStatus('denied');
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 },
    );
    watchRef.current = { watch, timer: setTimeout(stop, 12000) };
  };

  useEffect(() => {
    if (autoLocate && !value) locate();
  }, []); // eslint-disable-line

  return (
    <div className="picker">
      <div className="picker-buttons">
        <button type="button" className="btn" onClick={locate} disabled={status === 'locating'}>
          <UiIcon name="pin" /> {status === 'locating' ? t('locating') : t('locate')}
        </button>
        {photoGps && (
          <button type="button" className="btn" onClick={() => onChange(photoGps)}>
            <UiIcon name="gallery" /> {t('fromPhoto')}
          </button>
        )}
        {accuracy !== undefined && <span className="muted">{t('accuracy', { m: accuracy })}</span>}
      </div>
      <div ref={el} className="picker-map" />
      <p className="hint">{status === 'denied' ? t('geoDenied') : t('tapMap')}</p>
      {value && !inBaku(value.lat, value.lng) && <p className="warn">{t('outsideBaku')}</p>}
    </div>
  );
}
