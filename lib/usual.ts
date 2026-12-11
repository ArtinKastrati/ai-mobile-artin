import type { Order } from '@/context/DataContext';

const MONTH_MS = 30 * 24 * 60 * 60_000;

/** Same restaurant + same dishes, options and quantities = the same order. */
export function orderSignature(o: Order): string {
  const lines = (o.itemsRaw ?? [])
    .map((i) => {
      const mods = (i.selectedModifiers ?? []).map((m: any) => `${m.groupTitle ?? ''}:${m.choiceName ?? ''}`).sort().join(',');
      return `${i.menuItemId}x${i.quantity}[${mods}]`;
    })
    .sort()
    .join('|');
  return `${o.restaurantId}#${lines}`;
}

const time = (o: Order) => (o.createdAt ? new Date(o.createdAt).getTime() : 0);

/**
 * The customer's "usual": the delivered order they've repeated most (at
 * least twice; the latest one if tied). Otherwise their last delivered order
 * if it was in the past 30 days. Only orders that can be rebuilt count.
 */
export function findUsual(orders: Order[], now: number = Date.now()): { order: Order; times: number } | null {
  const delivered = orders.filter((o) => o.status === 'delivered' && (o.itemsRaw?.length ?? 0) > 0);
  if (delivered.length === 0) return null;

  const groups = new Map<string, Order[]>();
  for (const o of delivered) {
    const k = orderSignature(o);
    groups.set(k, [...(groups.get(k) ?? []), o]);
  }
  let best: Order[] | null = null;
  for (const g of Array.from(groups.values())) {
    if (g.length < 2) continue;
    if (!best || g.length > best.length || (g.length === best.length && Math.max(...g.map(time)) > Math.max(...best.map(time)))) {
      best = g;
    }
  }
  if (best) {
    const latest = [...best].sort((a, b) => time(b) - time(a))[0];
    return { order: latest, times: best.length };
  }

  const last = [...delivered].sort((a, b) => time(b) - time(a))[0];
  return now - time(last) <= MONTH_MS ? { order: last, times: 1 } : null;
}
