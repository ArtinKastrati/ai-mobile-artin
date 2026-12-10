import { Platform } from 'react-native';
import { supabase } from '@/lib/supabase';
import type { SelectedModifier } from '@/context/CartContext';

export type GroupOrder = {
  id: string;
  hostId: string;
  hostName: string;
  restaurantId: string;
  status: 'open' | 'ordered' | 'closed';
  orderId: string | null;
  createdAt: string;
};

export type GroupMember = { userId: string; userName: string; joinedAt: string };

export type GroupItem = {
  id: string;
  userId: string;
  userName: string;
  menuItemId: string;
  quantity: number;
  selectedModifiers: SelectedModifier[];
  specialInstructions: string | null;
  createdAt: string;
};

type Res<T> = { data: T | null; error: string | null };

/** Start a group order for a restaurant; returns the share code. */
export async function createGroupOrder(restaurantId: string, name: string): Promise<Res<string>> {
  const { data, error } = await supabase.rpc('create_group_order', { p_restaurant_id: restaurantId, p_name: name });
  return { data: (data as string) ?? null, error: error?.message ?? null };
}

/** Join with a code (safe to call again). data=false when the code doesn't exist. */
export async function joinGroupOrder(code: string, name: string): Promise<Res<boolean>> {
  const { data, error } = await supabase.rpc('join_group_order', { p_code: code, p_name: name });
  return { data: (data as boolean) ?? null, error: error?.message ?? null };
}

export async function fetchGroup(code: string): Promise<Res<{ group: GroupOrder; members: GroupMember[]; items: GroupItem[] }>> {
  const [g, m, i] = await Promise.all([
    supabase.from('group_orders').select('*').eq('id', code).maybeSingle(),
    supabase.from('group_order_members').select('*').eq('group_id', code).order('joined_at'),
    supabase.from('group_order_items').select('*').eq('group_id', code).order('created_at'),
  ]);
  const error = g.error ?? m.error ?? i.error;
  if (error) return { data: null, error: error.message };
  if (!g.data) return { data: null, error: null };
  return {
    error: null,
    data: {
      group: {
        id: g.data.id,
        hostId: g.data.host_id,
        hostName: g.data.host_name,
        restaurantId: g.data.restaurant_id,
        status: g.data.status,
        orderId: g.data.order_id,
        createdAt: g.data.created_at,
      },
      members: (m.data ?? []).map((r: any) => ({ userId: r.user_id, userName: r.user_name, joinedAt: r.joined_at })),
      items: (i.data ?? []).map((r: any) => ({
        id: r.id,
        userId: r.user_id,
        userName: r.user_name,
        menuItemId: r.menu_item_id,
        quantity: r.quantity,
        selectedModifiers: r.selected_modifiers ?? [],
        specialInstructions: r.special_instructions,
        createdAt: r.created_at,
      })),
    },
  };
}

export async function addGroupItem(
  code: string,
  userId: string,
  userName: string,
  menuItemId: string,
  quantity: number,
  selectedModifiers: SelectedModifier[],
  notes: string
) {
  const { error } = await supabase.from('group_order_items').insert({
    group_id: code,
    user_id: userId,
    user_name: userName,
    menu_item_id: menuItemId,
    quantity,
    selected_modifiers: selectedModifiers,
    special_instructions: notes || null,
  });
  return error?.message ?? null;
}

export async function setGroupItemQuantity(id: string, quantity: number) {
  const { error } =
    quantity <= 0
      ? await supabase.from('group_order_items').delete().eq('id', id)
      : await supabase.from('group_order_items').update({ quantity }).eq('id', id);
  return error?.message ?? null;
}

export async function markGroupOrdered(code: string, orderId: string) {
  const { error } = await supabase.from('group_orders').update({ status: 'ordered', order_id: orderId }).eq('id', code);
  return error?.message ?? null;
}

/** Link friends can open (the web app works on every phone). */
export function groupShareLink(code: string) {
  const origin =
    Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.origin : 'https://ai-mobile-artin.vercel.app';
  return `${origin}/group/${code}`;
}

/** Same colour for the same person everywhere. */
const PALETTE = ['#F4511E', '#7B3FE4', '#0EA5E9', '#16A34A', '#E11D48', '#F59E0B', '#0D9488', '#DB2777'];
export function personColor(userId: string) {
  let h = 0;
  for (let i = 0; i < userId.length; i++) h = (h * 31 + userId.charCodeAt(i)) >>> 0;
  return PALETTE[h % PALETTE.length];
}
