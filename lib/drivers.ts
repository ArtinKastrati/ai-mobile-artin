import { supabase } from '@/lib/supabase';

/**
 * Driver actions. Drivers never write to orders directly: these database
 * functions (supabase/drivers.sql) check every step.
 */

const ERROR_KEYS: [string, string][] = [
  ['TAKEN', 'driver.errorTaken'],
  ['BUSY', 'driver.errorBusy'],
  ['STEP', 'driver.errorStep'],
  ['DRIVER_ONLY', 'driver.errorDriverOnly'],
];

/** Translation key for a refusal from the database, or the generic one. */
export function driverErrorKey(message: string): string {
  const hit = ERROR_KEYS.find(([code]) => message.startsWith(code + ':'));
  return hit ? hit[1] : 'driver.errorGeneric';
}

async function call(fn: string, args: Record<string, unknown>): Promise<{ errorKey: string | null }> {
  const { error } = await supabase.rpc(fn, args);
  return { errorKey: error ? driverErrorKey(error.message) : null };
}

export const acceptDelivery = (orderId: string) => call('accept_delivery', { p_order_id: orderId });
export const markPickedUp = (orderId: string) => call('driver_picked_up', { p_order_id: orderId });
export const markDelivered = (orderId: string) => call('driver_delivered', { p_order_id: orderId });

export async function sendDriverLocation(orderId: string, lat: number, lng: number, heading: number | null) {
  const { error } = await supabase.rpc('update_driver_location', {
    p_order_id: orderId,
    p_lat: lat,
    p_lng: lng,
    p_heading: heading,
  });
  return { error: error?.message ?? null };
}
