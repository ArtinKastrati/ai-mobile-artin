import type { Order } from '@/context/DataContext';
import { kosovoDayKey, kosovoTime } from '@/lib/hours';

/**
 * Restaurant stats, worked out from the orders the dashboard already has
 * (the database only lets staff see their own restaurant's orders).
 * Days and hours are Kosovo time. Cancelled orders don't count as sales.
 */

export type StatsDish = { id: string; name: string; quantity: number; revenue: number };
export type StatsDay = { key: string; dow: number; sales: number; orders: number };
export type StatsRestaurant = { restaurantId: string; sales: number; orders: number };

export type Stats = {
  sales: number;
  orders: number;
  avgOrder: number;
  cancelled: number;
  /** Share of this period's orders that were cancelled, 0–1. */
  cancelRate: number;
  /** Change against the period just before, e.g. 0.25 = +25%. null when there's nothing to compare. */
  salesChange: number | null;
  ordersChange: number | null;
  /** One entry per day, oldest first; the last one is today. */
  daily: StatsDay[];
  /** heat[weekday][hour] = orders; weekday 0 = Sunday. */
  heat: number[][];
  peak: { dow: number; hour: number; orders: number } | null;
  topDishes: StatsDish[];
  byRestaurant: StatsRestaurant[];
};

type MenuLookup = { id: string; name: string; price: number }[];

const DAY_MS = 86_400_000;

/** "YYYY-MM-DD" n calendar days before the given day key. */
function shiftDay(key: string, n: number): string {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d) - n * DAY_MS).toISOString().slice(0, 10);
}

function dowOfKey(key: string): number {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** "Classic Burger (Large) [Notes: x] x2" → name + quantity, for orders without item details. */
export function parseLine(line: string): { name: string; quantity: number } {
  const m = line.match(/^(.*?)(?: \([^)]*\))?(?: \[Notes:[^\]]*\])?\s+x(\d+)$/);
  if (!m) return { name: line.trim(), quantity: 1 };
  return { name: m[1].trim(), quantity: Number(m[2]) || 1 };
}

const change = (now: number, before: number) => (before > 0 ? (now - before) / before : null);
const cents = (n: number) => Math.round(n * 100) / 100;

export function computeStats(orders: Order[], menu: MenuLookup, days: number, now: number = Date.now()): Stats {
  const today = kosovoDayKey(new Date(now));
  const dayKeys = Array.from({ length: days }, (_, i) => shiftDay(today, days - 1 - i));
  const first = dayKeys[0];
  const prevFirst = shiftDay(first, days);

  const daily: StatsDay[] = dayKeys.map((key) => ({ key, dow: dowOfKey(key), sales: 0, orders: 0 }));
  const dayIndex = new Map(dayKeys.map((k, i) => [k, i]));
  const heat = Array.from({ length: 7 }, () => new Array(24).fill(0));
  const menuById = new Map(menu.map((m) => [m.id, m]));
  const dishes = new Map<string, StatsDish>();
  const rests = new Map<string, StatsRestaurant>();

  let sales = 0;
  let count = 0;
  let cancelled = 0;
  let prevSales = 0;
  let prevCount = 0;

  for (const o of orders) {
    if (!o.createdAt) continue;
    const when = new Date(o.createdAt);
    const key = kosovoDayKey(when);
    const isCancelled = o.status === 'cancelled';

    if (key >= prevFirst && key < first) {
      if (!isCancelled) {
        prevSales += o.total;
        prevCount++;
      }
      continue;
    }
    const i = dayIndex.get(key);
    if (i === undefined) continue;
    if (isCancelled) {
      cancelled++;
      continue;
    }

    sales += o.total;
    count++;
    daily[i].sales += o.total;
    daily[i].orders++;

    const { dow, minutes } = kosovoTime(when);
    heat[dow][Math.floor(minutes / 60)]++;

    const r = rests.get(o.restaurantId) ?? { restaurantId: o.restaurantId, sales: 0, orders: 0 };
    r.sales += o.total;
    r.orders++;
    rests.set(o.restaurantId, r);

    if (o.itemsRaw && o.itemsRaw.length > 0) {
      for (const it of o.itemsRaw) {
        const dish = menuById.get(it.menuItemId);
        const qty = Number(it.quantity) || 1;
        const extras = (it.selectedModifiers ?? []).reduce((s: number, m: any) => s + (Number(m.price) || 0), 0);
        const id = it.menuItemId;
        const d = dishes.get(id) ?? { id, name: dish?.name ?? '?', quantity: 0, revenue: 0 };
        d.quantity += qty;
        if (dish) d.revenue += (dish.price + extras) * qty;
        dishes.set(id, d);
      }
    } else {
      for (const line of o.items) {
        const { name, quantity } = parseLine(line);
        const id = `name:${name.toLowerCase()}`;
        const d = dishes.get(id) ?? { id, name, quantity: 0, revenue: 0 };
        d.quantity += quantity;
        dishes.set(id, d);
      }
    }
  }

  let peak: Stats['peak'] = null;
  heat.forEach((row, dow) =>
    row.forEach((n, hour) => {
      if (n > 0 && (!peak || n > peak.orders)) peak = { dow, hour, orders: n };
    })
  );

  const all = count + cancelled;
  return {
    sales: cents(sales),
    orders: count,
    avgOrder: count ? cents(sales / count) : 0,
    cancelled,
    cancelRate: all ? cancelled / all : 0,
    salesChange: change(sales, prevSales),
    ordersChange: change(count, prevCount),
    daily: daily.map((d) => ({ ...d, sales: cents(d.sales) })),
    heat,
    peak,
    topDishes: Array.from(dishes.values())
      .map((d) => ({ ...d, revenue: cents(d.revenue) }))
      .sort((a, b) => b.quantity - a.quantity || b.revenue - a.revenue || a.name.localeCompare(b.name))
      .slice(0, 5),
    byRestaurant: Array.from(rests.values())
      .map((r) => ({ ...r, sales: cents(r.sales) }))
      .sort((a, b) => b.sales - a.sales),
  };
}
