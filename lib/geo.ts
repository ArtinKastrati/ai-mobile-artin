/** Map maths for deliveries: distances and arrival estimates. */

export type LatLng = { lat: number; lng: number };

const EARTH_KM = 6371;
const ROAD_FACTOR = 1.35; // streets aren't straight lines
const CITY_KMH = 22; // a scooter or car across Prishtina, with traffic
const MIN_MINUTES = 2;

const rad = (d: number) => (d * Math.PI) / 180;

/** Straight-line distance in km. */
export function distanceKm(a: LatLng, b: LatLng): number {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Rough minutes to drive through the given points in order. */
export function etaMinutes(...points: (LatLng | null | undefined)[]): number | null {
  if (points.some((p) => !isLatLng(p))) return null;
  let km = 0;
  for (let i = 1; i < points.length; i++) km += distanceKm(points[i - 1]!, points[i]!);
  return Math.max(MIN_MINUTES, Math.round(((km * ROAD_FACTOR) / CITY_KMH) * 60));
}

/** "850 m" / "2.4 km" */
export function formatDistance(km: number): string {
  return km < 1 ? `${Math.max(50, Math.round((km * 1000) / 50) * 50)} m` : `${km.toFixed(1)} km`;
}

export function isLatLng(p: unknown): p is LatLng {
  const v = p as LatLng | null | undefined;
  return !!v && Number.isFinite(v.lat) && Number.isFinite(v.lng);
}

/** A LatLng from two nullable columns, or null. */
export function toLatLng(lat: unknown, lng: unknown): LatLng | null {
  const p = { lat: Number(lat), lng: Number(lng) };
  return lat != null && lng != null && isLatLng(p) ? p : null;
}

/** Link that opens turn-by-turn directions in the phone's maps app. */
export function directionsUrl(to: LatLng, platform: string): string {
  return platform === 'ios'
    ? `https://maps.apple.com/?daddr=${to.lat},${to.lng}&dirflg=d`
    : `https://www.google.com/maps/dir/?api=1&destination=${to.lat},${to.lng}&travelmode=driving`;
}

/**
 * Should a new driver position be sent? At most every 5 s, and only after
 * 20 m of movement, but at least every 20 s so the customer sees it's live.
 */
export function shouldSendPosition(
  last: { at: number; pos: LatLng } | null,
  pos: LatLng,
  now: number
): boolean {
  if (!last) return true;
  const elapsed = now - last.at;
  if (elapsed >= 20_000) return true;
  return elapsed >= 5_000 && distanceKm(last.pos, pos) >= 0.02;
}
