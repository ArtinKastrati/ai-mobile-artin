/**
 * Loads Leaflet (the web map library) once, from unpkg, and resolves with it.
 * Web only: phones use react-native-maps instead.
 */
let loading: Promise<any> | null = null;

export function loadLeaflet(): Promise<any> {
  const w = window as any;
  if (w.L) return Promise.resolve(w.L);
  if (loading) return loading;
  loading = new Promise((resolve, reject) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
    document.head.appendChild(link);

    const script = document.createElement('script');
    script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
    script.onload = () => resolve(w.L);
    script.onerror = () => {
      loading = null;
      reject(new Error('Map could not load'));
    };
    document.head.appendChild(script);
  });
  return loading;
}

export const TILE_URL = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
export const TILE_ATTRIBUTION = '© OpenStreetMap contributors';

/** Prishtina city centre: where maps start when there's nothing else to show. */
export const PRISHTINA = { lat: 42.6629, lng: 21.1655 };
