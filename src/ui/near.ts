/** Where the user is: from GPS (no label) or from an address / metro they picked. */
export interface Near {
  lat: number;
  lng: number;
  label?: string;
}

export const RADII = [1, 3, 5, 10];

export function locate(onNear: (n: Near) => void, onError: () => void, onDone?: () => void) {
  if (!navigator.geolocation) {
    onError();
    onDone?.();
    return;
  }
  navigator.geolocation.getCurrentPosition(
    (p) => {
      onNear({ lat: p.coords.latitude, lng: p.coords.longitude });
      onDone?.();
    },
    () => {
      onError();
      onDone?.();
    },
    { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
  );
}
