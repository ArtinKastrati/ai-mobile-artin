// FoodRush — sends push notifications when an order changes.
//
// Called by a Supabase Database Webhook on public.orders (INSERT and UPDATE).
//   • new order          → the restaurant's staff ("New order #A1B2C3 · €5.79")
//   • status changed     → the customer ("Your order is on the way 🛵")
// Web browsers get Web Push (VAPID); phones get Expo push.
//
// Secrets (Supabase → Edge Functions → Secrets):
//   VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY  – from .env.push.local
//   VAPID_SUBJECT                        – e.g. mailto:you@example.com
//   WEBHOOK_SECRET                       – any long random text; the webhook sends it
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided automatically.

import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

type Lang = 'en' | 'sq';
type Order = { id: string; user_id: string; restaurant_id: string; status: string; total: number; scheduled_for?: string | null };
type Token = { id: number; kind: 'web' | 'expo'; token: string; subscription: unknown; lang: Lang };

const TEXT: Record<Lang, Record<string, { title: string; body: string }>> = {
  en: {
    preparing: { title: 'Your order is being prepared 👨‍🍳', body: '{rest} is making your food now.' },
    on_the_way: { title: 'Your order is on the way 🛵', body: 'It\'s heading to you from {rest}.' },
    delivered: { title: 'Delivered — enjoy! ✅', body: 'How was {rest}? Tap to rate your order.' },
    cancelled: { title: 'Your order was cancelled', body: '{rest} couldn\'t take your order this time.' },
    new_order: { title: 'New order #{id} 🔔', body: '€{total} · tap to open the dashboard' },
    new_scheduled: { title: 'New scheduled order #{id} 📅', body: '€{total} · for {when}' },
  },
  sq: {
    preparing: { title: 'Porosia juaj po përgatitet 👨‍🍳', body: '{rest} po e përgatit ushqimin tuaj.' },
    on_the_way: { title: 'Porosia juaj është rrugës 🛵', body: 'Po vjen nga {rest}.' },
    delivered: { title: 'U dorëzua — ju bëftë mirë! ✅', body: 'Si ishte {rest}? Prekni për ta vlerësuar.' },
    cancelled: { title: 'Porosia juaj u anulua', body: '{rest} nuk mundi ta pranojë porosinë këtë herë.' },
    new_order: { title: 'Porosi e re #{id} 🔔', body: '€{total} · prekni për të hapur panelin' },
    new_scheduled: { title: 'Porosi e planifikuar #{id} 📅', body: '€{total} · për {when}' },
  },
};

const fill = (s: string, vars: Record<string, string>) => s.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');

const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
webpush.setVapidDetails(
  Deno.env.get('VAPID_SUBJECT') ?? 'mailto:support@foodrush.app',
  Deno.env.get('VAPID_PUBLIC_KEY')!,
  Deno.env.get('VAPID_PRIVATE_KEY')!
);

async function send(tokens: Token[], key: string, vars: Record<string, string>, url: string, tag: string) {
  const expo: unknown[] = [];
  const gone: number[] = [];

  await Promise.all(
    tokens.map(async (t) => {
      const text = TEXT[t.lang === 'sq' ? 'sq' : 'en'][key];
      const title = fill(text.title, vars);
      const body = fill(text.body, vars);
      if (t.kind === 'web') {
        try {
          await webpush.sendNotification(t.subscription as webpush.PushSubscription, JSON.stringify({ title, body, url, tag }));
        } catch (e) {
          const code = (e as { statusCode?: number }).statusCode;
          if (code === 404 || code === 410) gone.push(t.id); // browser unsubscribed
          else console.error('web push failed', code, (e as Error).message);
        }
      } else {
        expo.push({ to: t.token, title, body, sound: 'default', channelId: 'orders', data: { url } });
      }
    })
  );

  if (expo.length) {
    const res = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(expo),
    });
    if (!res.ok) console.error('expo push failed', res.status, await res.text());
  }
  if (gone.length) await supabase.from('push_tokens').delete().in('id', gone);
}

function whenText(iso: string) {
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Belgrade', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(iso));
}

Deno.serve(async (req) => {
  if (req.headers.get('x-webhook-secret') !== Deno.env.get('WEBHOOK_SECRET')) {
    return new Response('forbidden', { status: 403 });
  }

  const payload = await req.json();
  const order = payload.record as Order | null;
  const old = payload.old_record as Order | null;
  if (!order || payload.table !== 'orders') return new Response('ignored');

  const { data: restaurant } = await supabase.from('restaurants').select('name').eq('id', order.restaurant_id).maybeSingle();
  const vars = {
    id: order.id.slice(-6).toUpperCase(),
    total: Number(order.total).toFixed(2),
    rest: restaurant?.name ?? 'FoodRush',
    when: order.scheduled_for ? whenText(order.scheduled_for) : '',
  };

  if (payload.type === 'INSERT') {
    // the restaurant's staff
    const { data: staff } = await supabase
      .from('profiles')
      .select('id')
      .eq('restaurant_id', order.restaurant_id)
      .in('role', ['restaurant_admin', 'employee']);
    const ids = (staff ?? []).map((p) => p.id);
    if (ids.length) {
      const { data: tokens } = await supabase.from('push_tokens').select('*').in('user_id', ids);
      await send((tokens ?? []) as Token[], order.scheduled_for ? 'new_scheduled' : 'new_order', vars, '/admin', `new-${order.id}`);
    }
    return new Response('ok');
  }

  if (payload.type === 'UPDATE' && old && old.status !== order.status && TEXT.en[order.status]) {
    const { data: tokens } = await supabase.from('push_tokens').select('*').eq('user_id', order.user_id);
    await send((tokens ?? []) as Token[], order.status, vars, `/orders/${order.id}`, `order-${order.id}`);
  }
  return new Response('ok');
});
