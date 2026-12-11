import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { sendOrderMessage } from '@/lib/drivers';
import { haptics } from '@/lib/haptics';

export type OrderMessage = { id: number; sender: 'customer' | 'driver'; kind: string; createdAt: string };

const toMessage = (r: any): OrderMessage => ({ id: r.id, sender: r.sender, kind: r.kind, createdAt: r.created_at });

/**
 * Ready-made messages between a customer and their driver, live.
 * `me` is who is looking, so a message from the other side can buzz.
 */
export function useOrderMessages(orderId: string | null | undefined, me: 'customer' | 'driver', onIncoming?: (m: OrderMessage) => void) {
  const [messages, setMessages] = useState<OrderMessage[]>([]);
  const incoming = useRef(onIncoming);
  incoming.current = onIncoming;

  useEffect(() => {
    if (!orderId) {
      setMessages([]);
      return;
    }
    let alive = true;
    supabase
      .from('order_messages')
      .select('*')
      .eq('order_id', orderId)
      .order('created_at', { ascending: true })
      .then(({ data }) => {
        if (alive) setMessages((data ?? []).map(toMessage));
      });

    const channel = supabase
      .channel(`order-messages-${orderId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'order_messages', filter: `order_id=eq.${orderId}` },
        (payload: any) => {
          const m = toMessage(payload.new);
          setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]));
          if (m.sender !== me) {
            haptics.notificationSuccess();
            incoming.current?.(m);
          }
        }
      )
      .subscribe();

    return () => {
      alive = false;
      supabase.removeChannel(channel);
    };
  }, [orderId, me]);

  const send = useCallback(
    async (kind: string) => {
      if (!orderId) return { errorKey: 'driver.errorGeneric' };
      haptics.light();
      return sendOrderMessage(orderId, kind);
    },
    [orderId]
  );

  return { messages, send };
}
