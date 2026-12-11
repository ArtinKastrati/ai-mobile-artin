import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { toLatLng, type LatLng } from '@/lib/geo';

export type DriverFix = LatLng & { heading: number | null; updatedAt: string };

/**
 * The live position of the driver delivering an order (customer side).
 * Only the order's customer, its driver, the restaurant's staff and admins
 * can read it; it disappears when the order is delivered or cancelled.
 */
export function useDriverLocation(orderId: string | null | undefined): DriverFix | null {
  const [fix, setFix] = useState<DriverFix | null>(null);

  useEffect(() => {
    if (!orderId) {
      setFix(null);
      return;
    }
    let alive = true;
    const apply = (row: any) => {
      const p = row ? toLatLng(row.lat, row.lng) : null;
      if (alive) setFix(p ? { ...p, heading: row.heading ?? null, updatedAt: row.updated_at } : null);
    };

    supabase
      .from('driver_locations')
      .select('*')
      .eq('order_id', orderId)
      .maybeSingle()
      .then(({ data }) => apply(data));

    const channel = supabase
      .channel(`driver-location-${orderId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'driver_locations', filter: `order_id=eq.${orderId}` },
        (payload: any) => apply(payload.eventType === 'DELETE' ? null : payload.new)
      )
      .subscribe();

    return () => {
      alive = false;
      supabase.removeChannel(channel);
    };
  }, [orderId]);

  return fix;
}
