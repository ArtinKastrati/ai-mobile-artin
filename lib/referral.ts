import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '@/lib/supabase';
import { appOrigin } from '@/lib/share';

/**
 * Invite a friend: both get free delivery. The rules live in the database
 * (supabase/launch-features.sql): a code works once, only before your first
 * order, and never on yourself.
 */

const PENDING_KEY = 'pending_referral_code';

export function referralLink(code: string) {
  return `${appOrigin()}/auth?ref=${encodeURIComponent(code)}`;
}

export async function fetchMyReferralCode(): Promise<string | null> {
  const { data, error } = await supabase.rpc('my_referral_code');
  return error ? null : (data as string);
}

export async function fetchInviteStats(userId: string) {
  const [joined, credits] = await Promise.all([
    supabase.from('referrals').select('status').eq('referrer_id', userId),
    supabase.from('delivery_credits').select('id').eq('user_id', userId).is('used_order_id', null),
  ]);
  const rows = (joined.data ?? []) as { status: string }[];
  return {
    joined: rows.length,
    rewarded: rows.filter((r) => r.status === 'rewarded').length,
    credits: credits.data?.length ?? 0,
  };
}

/** Unused free-delivery credits of the signed-in user. */
export async function fetchCreditCount(userId: string): Promise<number> {
  const { data } = await supabase.from('delivery_credits').select('id').eq('user_id', userId).is('used_order_id', null);
  return data?.length ?? 0;
}

export type RedeemResult = 'ok' | 'invalid' | 'own' | 'used' | 'not_new' | 'signin' | 'error';

export async function redeemReferral(code: string): Promise<RedeemResult> {
  const { data, error } = await supabase.rpc('redeem_referral', { p_code: code.trim().toUpperCase() });
  return error ? 'error' : ((data as RedeemResult) ?? 'error');
}

/** A code from a sign-up form or an invite link, used once signed in. */
export async function setPendingReferral(code: string | null) {
  if (code && code.trim()) await AsyncStorage.setItem(PENDING_KEY, code.trim().toUpperCase()).catch(() => {});
  else await AsyncStorage.removeItem(PENDING_KEY).catch(() => {});
}

export async function takePendingReferral(): Promise<string | null> {
  const code = await AsyncStorage.getItem(PENDING_KEY).catch(() => null);
  if (code) await AsyncStorage.removeItem(PENDING_KEY).catch(() => {});
  return code;
}
