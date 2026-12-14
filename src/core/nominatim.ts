/**
 * Street address for a point, from OpenStreetMap's Nominatim. Only the venue's coordinates are
 * sent — once, when you place the pin — within Nominatim's usage policy (≤ 1 request/second).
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
