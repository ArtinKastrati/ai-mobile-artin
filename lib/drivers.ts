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
  ['OFFLINE', 'driver.errorOffline'],
  ['STAFF_ONLY', 'driver.errorStaffOnly'],
  ['PREP', 'driver.errorPrep'],
  ['MESSAGE', 'driver.errorMessage'],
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

/** Finish a delivery with the customer's 4-digit code. */
export async function markDelivered(orderId: string, code: string): Promise<{ result: 'ok' | 'wrong' | 'locked' | null; errorKey: string | null }> {
  const { data, error } = await supabase.rpc('driver_delivered', { p_order_id: orderId, p_code: code });
  if (error) return { result: null, errorKey: driverErrorKey(error.message) };
  return { result: data as 'ok' | 'wrong' | 'locked', errorKey: null };
}

export const setDriverOnline = (online: boolean) => call('set_driver_online', { p_online: online });

// Restaurant staff
export const startPreparing = (orderId: string, minutes: number) => call('start_preparing', { p_order_id: orderId, p_minutes: minutes });
export const markFoodReady = (orderId: string) => call('mark_food_ready', { p_order_id: orderId });

// Quick messages (ready-made texts only)
export const CUSTOMER_MESSAGES = ['coming_down', 'leave_at_door', 'ring_bell', 'wait_two'] as const;
export const DRIVER_MESSAGES = ['at_restaurant', 'arrived', 'running_late', 'cant_find'] as const;
export const sendOrderMessage = (orderId: string, kind: string) => call('send_order_message', { p_order_id: orderId, p_kind: kind });

/** The customer's hand-over code (only the customer of the order can read it). */
export async function fetchHandoverCode(orderId: string): Promise<string | null> {
  const { data } = await supabase.from('order_handover').select('code').eq('order_id', orderId).maybeSingle();
  return (data?.code as string | undefined) ?? null;
}

export async function sendDriverLocation(orderId: string, lat: number, lng: number, heading: number | null) {
  const { error } = await supabase.rpc('update_driver_location', {
    p_order_id: orderId,
    p_lat: lat,
    p_lng: lng,
    p_heading: heading,
  });
  return { error: error?.message ?? null };
}
