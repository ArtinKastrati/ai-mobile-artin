import type { Order } from '@/context/DataContext';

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
