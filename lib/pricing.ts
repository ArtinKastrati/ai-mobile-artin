import { supabase } from '@/lib/supabase';
import { orderErrorKey } from '@/lib/orderErrors';

/**
 * Prices are decided by the database (supabase/order-pricing.sql). Checkout
 * asks it for a quote to check a promo code and show the confirmed total.
 */

export type QuoteLine = {
  menuItemId: string;
  quantity: number;
  selectedModifiers?: { groupTitle: string; choiceName: string; price: number }[];
  specialInstructions?: string;
};

export type Quote = { subtotal: number; delivery: number; discount: number; total: number };

export async function quoteOrder(
  restaurantId: string,
  items: QuoteLine[],
  promo: string | null
): Promise<{ quote: Quote } | { errorKey: string }> {
  const { data, error } = await supabase.rpc('quote_order', {
    p_restaurant_id: restaurantId,
    p_items: items,
    p_promo: promo,
  });
  if (error) return { errorKey: orderErrorKey(error.message) ?? 'checkout.errorGeneric' };
  const q = data as Record<string, number | string>;
  return {
    quote: {
      subtotal: Number(q.subtotal),
      delivery: Number(q.delivery),
      discount: Number(q.discount),
      total: Number(q.total),
    },
  };
}
