/**
 * Street address for a point, from OpenStreetMap's Nominatim. Only the venue's coordinates are
 * sent, after the pin has stayed in place for a moment, within Nominatim's usage policy
 * (at most 1 request per second).
 */
export interface ReverseResult {
  address?: string;
  settlement?: string;
}

let last = 0;

export async function reverseGeocode(lat: number, lng: number, signal?: AbortSignal): Promise<ReverseResult> {
  const wait = last + 1100 - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  last = Date.now();
  const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&addressdetails=1&accept-language=az&lat=${lat.toFixed(6)}&lon=${lng.toFixed(6)}`;
  const res = await fetch(url, signal ? { signal } : {});
  if (!res.ok) return {};
  const data = (await res.json()) as { address?: Record<string, string> };
  const a = data.address ?? {};
  const street = [a['road'] ?? a['pedestrian'] ?? a['footway'], a['house_number']].filter(Boolean).join(' ');
  const place = a['amenity'] ?? a['leisure'] ?? a['building'];
  const settlement = a['village'] ?? a['town'] ?? a['suburb'] ?? a['quarter'] ?? a['neighbourhood'];
  return {
    ...(street || place ? { address: street || place } : {}),
    ...(settlement && !/rayonu$/i.test(settlement) ? { settlement } : {}),
  };
}

export interface Place {
  lat: number;
  lng: number;
  label: string;
}

/**
 * Finds an address, street or settlement inside Baku. Only the text the user typed is sent,
 * and only when they press search.
 */
export async function searchAddress(query: string, lang: string): Promise<Place[]> {
  const wait = last + 1100 - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  last = Date.now();
  const params = new URLSearchParams({
    format: 'jsonv2',
    q: query,
    countrycodes: 'az',
    viewbox: '49.55,40.7,50.6,40.0',
    bounded: '1',
    limit: '6',
    'accept-language': lang,
  });
  const res = await fetch(`https://nominatim.openstreetmap.org/search?${params}`);
  if (!res.ok) return [];
  const data = (await res.json()) as { lat: string; lon: string; display_name: string }[];
  const places = data.map((d) => ({
    lat: Number(d.lat),
    lng: Number(d.lon),
    // "Nizami küçəsi, Səbail rayonu, Bakı, AZ1000, Azərbaycan" → first three parts.
    label: d.display_name
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s && !/^AZ\s?\d+$|^Azərbaycan$|^Azerbaijan$|^Азербайджан$|^阿塞拜疆$/i.test(s))
      .slice(0, 3)
      .join(', '),
  }));
  // A long street is several OSM ways with the same name: keep one.
  return places.filter((p, i) => places.findIndex((q) => q.label === p.label) === i);
}
