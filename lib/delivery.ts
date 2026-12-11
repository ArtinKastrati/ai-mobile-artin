import type { Order } from '@/context/DataContext';
import { etaMinutes, type LatLng } from '@/lib/geo';

/** How many portions are in the bag (2× burger = 2), not how many lines. */
export function portionCount(o: Pick<Order, 'items' | 'itemsRaw'>): number {
  if (o.itemsRaw && o.itemsRaw.length > 0) {
    return o.itemsRaw.reduce((n, it) => n + (Number(it.quantity) || 1), 0);
  }
  return o.items.reduce((n, line) => {
    const m = line.match(/\sx(\d+)$/);
    return n + (m ? Number(m[1]) || 1 : 1);
  }, 0);
}

/**
 * Checkout stores the address, then the customer's note on a new line
 * ("Note for the driver: 3rd floor"). Split them so the note can stand out.
 */
export function splitAddress(details: string | undefined): { address: string; note: string | null } {
  if (!details) return { address: '', note: null };
  const [first, ...rest] = details.split('\n');
  const note = rest.join(' ').trim().replace(/^[^:]{1,40}:\s*/, '');
  return { address: first.trim(), note: note || null };
}

/** Minutes until the food is ready (0 = ready now), or null when the restaurant gave no time. */
export function minutesUntilReady(o: Pick<Order, 'readyAt' | 'foodReadyAt'>, now: number = Date.now()): number | null {
  if (o.foodReadyAt) return 0;
  if (!o.readyAt) return null;
  return Math.max(0, Math.round((new Date(o.readyAt).getTime() - now) / 60_000));
}

const HANDOVER_MIN = 1; // parking, stairs, handing over

/**
 * Best guess of minutes until the customer has the food:
 *  • on the way: driver → home
 *  • driver heading to the restaurant: the later of (food ready, driver there) + restaurant → home
 *  • no driver yet but cooking: food ready (at least 5 min to find a driver) + restaurant → home
 * null when there isn't enough to go on.
 */
export function arrivalMinutes(
  o: Pick<Order, 'status' | 'readyAt' | 'foodReadyAt' | 'driverId'>,
  places: { driver?: LatLng | null; restaurant?: LatLng | null; home?: LatLng | null },
  now: number = Date.now()
): number | null {
  const { driver, restaurant, home } = places;
  if (o.status === 'on_the_way') return etaMinutes(driver, home);
  if (o.status !== 'pending' && o.status !== 'preparing') return null;
  const ride = etaMinutes(restaurant, home);
  if (ride === null) return null;
  const ready = minutesUntilReady(o, now);
  if (o.driverId && driver) {
    const toRestaurant = etaMinutes(driver, restaurant) ?? 0;
    return Math.max(ready ?? 0, toRestaurant) + HANDOVER_MIN + ride;
  }
  if (ready === null) return null;
  return Math.max(ready, 5) + HANDOVER_MIN + ride;
}
