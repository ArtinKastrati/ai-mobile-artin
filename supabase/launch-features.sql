-- ════════════════════════════════════════════════════════════════════════════
-- FoodRush — launch features
-- Run this ONCE in Supabase Dashboard → SQL Editor → New query → Run.
-- Safe to run again: every statement replaces what it creates.
--
-- Adds:
--   1. Sold out dishes        (menu_items.is_available)
--   2. Opening hours          (restaurants.opening_hours, orders.scheduled_for)
--   3. Invite a friend        (referral codes, free-delivery credits)
--   4. Push notifications     (push_tokens)
-- The database itself refuses orders for sold-out dishes, closed restaurants
-- and free-delivery credits the customer doesn't have.
-- ════════════════════════════════════════════════════════════════════════════


-- ── 1. Sold out ──────────────────────────────────────────────────────────────

alter table public.menu_items add column if not exists is_available boolean not null default true;


-- ── 2. Opening hours ────────────────────────────────────────────────────────
-- opening_hours: { "0": {"open":"10:00","close":"23:00"}, ... }  keys are
-- weekdays, 0 = Sunday. A missing day means closed that day. close earlier
-- than open means it closes after midnight. NULL = always open.

alter table public.restaurants add column if not exists opening_hours jsonb;
alter table public.orders add column if not exists scheduled_for timestamptz;

create or replace function public.is_open_at(hours jsonb, at_time timestamptz)
returns boolean
language plpgsql immutable
as $$
declare
  local_ts timestamp := at_time at time zone 'Europe/Belgrade';
  dow int := extract(dow from local_ts);
  t time := local_ts::time;
  today jsonb;
  yesterday jsonb;
  o time;
  c time;
begin
  if hours is null then
    return true;
  end if;

  today := hours -> dow::text;
  if today is not null and jsonb_typeof(today) = 'object' then
    o := (today ->> 'open')::time;
    c := (today ->> 'close')::time;
    if o < c and t >= o and t < c then return true; end if;
    if o >= c and t >= o then return true; end if;           -- opened today, closes after midnight
  end if;

  yesterday := hours -> ((dow + 6) % 7)::text;
  if yesterday is not null and jsonb_typeof(yesterday) = 'object' then
    o := (yesterday ->> 'open')::time;
    c := (yesterday ->> 'close')::time;
    if o >= c and t < c then return true; end if;            -- still open from last night
  end if;

  return false;
end;
$$;


-- ── 3. Invite a friend ──────────────────────────────────────────────────────

alter table public.profiles add column if not exists referral_code text unique;

create table if not exists public.referrals (
  id bigint generated always as identity primary key,
  referrer_id uuid not null references auth.users(id) on delete cascade,
  friend_id uuid not null unique references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'rewarded')),
  created_at timestamptz not null default now()
);

create table if not exists public.delivery_credits (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  source text not null check (source in ('welcome', 'referral')),
  used_order_id text,
  created_at timestamptz not null default now()
);

alter table public.referrals enable row level security;
alter table public.delivery_credits enable row level security;

drop policy if exists "See own referrals" on public.referrals;
create policy "See own referrals" on public.referrals
  for select using (auth.uid() = referrer_id or auth.uid() = friend_id);

drop policy if exists "See own credits" on public.delivery_credits;
create policy "See own credits" on public.delivery_credits
  for select using (auth.uid() = user_id);
-- no insert/update policies: only the functions below hand out and use credits

-- Your invite code, created the first time you ask for it.
create or replace function public.my_referral_code()
returns text
language plpgsql security definer set search_path = public
as $$
declare
  code text;
  alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  select referral_code into code from public.profiles where id = auth.uid();
  if code is not null then return code; end if;
  loop
    code := '';
    for i in 1..6 loop
      code := code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.profiles where referral_code = code);
  end loop;
  update public.profiles set referral_code = code where id = auth.uid();
  return code;
end;
$$;

-- Use a friend's code: only before your first order, never your own code.
-- The new customer gets a free-delivery credit right away; the friend who
-- invited them gets one when that first order is delivered.
create or replace function public.redeem_referral(p_code text)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  inviter uuid;
begin
  if me is null then return 'signin'; end if;
  select id into inviter from public.profiles where referral_code = upper(trim(p_code));
  if inviter is null then return 'invalid'; end if;
  if inviter = me then return 'own'; end if;
  if exists (select 1 from public.referrals where friend_id = me) then return 'used'; end if;
  if exists (select 1 from public.orders where user_id = me and status <> 'cancelled') then return 'not_new'; end if;

  insert into public.referrals (referrer_id, friend_id) values (inviter, me);
  insert into public.delivery_credits (user_id, source) values (me, 'referral');
  return 'ok';
end;
$$;

grant execute on function public.my_referral_code() to authenticated;
grant execute on function public.redeem_referral(text) to authenticated;


-- ── Order checks (new orders) ───────────────────────────────────────────────

create or replace function public.check_new_order()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  hours jsonb;
  credit_id bigint;
begin
  if not public.is_app_request() then
    return new;
  end if;

  if tg_op = 'UPDATE' then
    -- the delivery time is fixed once placed
    if new.scheduled_for is distinct from old.scheduled_for then
      raise exception 'The delivery time cannot be changed';
    end if;
    return new;
  end if;

  -- sold-out dishes
  if exists (
    select 1
    from jsonb_array_elements(coalesce(new.items_raw, '[]'::jsonb)) it
    join public.menu_items m on m.id = it ->> 'menuItemId'
    where not m.is_available
  ) then
    raise exception 'SOLD_OUT: a dish in this order is sold out';
  end if;

  -- opening hours
  select opening_hours into hours from public.restaurants where id = new.restaurant_id;
  if new.scheduled_for is null then
    if not public.is_open_at(hours, now()) then
      raise exception 'CLOSED: this restaurant is closed right now';
    end if;
  else
    if new.scheduled_for < now() + interval '15 minutes'
       or new.scheduled_for > now() + interval '7 days' then
      raise exception 'SCHEDULE: pick a time between 15 minutes and 7 days from now';
    end if;
    if not public.is_open_at(hours, new.scheduled_for) then
      raise exception 'CLOSED: the restaurant is closed at that time';
    end if;
  end if;

  -- free-delivery credit: must exist, and is used up by this order
  if new.promo_code_used = 'FREE_DELIVERY_CREDIT' then
    select id into credit_id from public.delivery_credits
    where user_id = new.user_id and used_order_id is null
    order by created_at
    limit 1
    for update skip locked;
    if credit_id is null then
      raise exception 'CREDIT: no free-delivery credit available';
    end if;
    update public.delivery_credits set used_order_id = new.id where id = credit_id;
  end if;

  return new;
end;
$$;

drop trigger if exists check_new_order on public.orders;
create trigger check_new_order
  before insert or update on public.orders
  for each row execute function public.check_new_order();

-- A cancelled order gives its free-delivery credit back.
-- A friend's first delivered order rewards the person who invited them.
create or replace function public.after_order_status()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  ref_id bigint;
  inviter uuid;
begin
  if new.status is not distinct from old.status then
    return null;
  end if;

  if new.status = 'cancelled' then
    update public.delivery_credits set used_order_id = null where used_order_id = new.id;
  end if;

  if new.status = 'delivered' then
    select id, referrer_id into ref_id, inviter from public.referrals
    where friend_id = new.user_id and status = 'pending'
    for update;
    if ref_id is not null then
      update public.referrals set status = 'rewarded' where id = ref_id;
      insert into public.delivery_credits (user_id, source) values (inviter, 'referral');
    end if;
  end if;

  return null;
end;
$$;

drop trigger if exists after_order_status on public.orders;
create trigger after_order_status
  after update on public.orders
  for each row execute function public.after_order_status();


-- ── 4. Push notifications ───────────────────────────────────────────────────
-- One row per device. kind 'web' stores the browser's push subscription,
-- kind 'expo' stores the phone's Expo push token. Only the Edge Function
-- (service role) reads other people's tokens to send them.

create table if not exists public.push_tokens (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind text not null check (kind in ('web', 'expo')),
  token text not null unique,                -- web: subscription endpoint, expo: push token
  subscription jsonb,                        -- web only: full subscription (keys)
  lang text not null default 'en' check (lang in ('en', 'sq')),
  created_at timestamptz not null default now()
);
alter table public.push_tokens add column if not exists lang text not null default 'en';

alter table public.push_tokens enable row level security;

drop policy if exists "Own push tokens" on public.push_tokens;
create policy "Own push tokens" on public.push_tokens
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Save this device for the signed-in user. If someone else used this browser
-- or phone before, the device moves to the new account.
create or replace function public.save_push_token(p_kind text, p_token text, p_subscription jsonb, p_lang text default 'en')
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  insert into public.push_tokens (user_id, kind, token, subscription, lang)
  values (auth.uid(), p_kind, p_token, p_subscription, case when p_lang = 'sq' then 'sq' else 'en' end)
  on conflict (token) do update
    set user_id = auth.uid(), kind = excluded.kind, subscription = excluded.subscription,
        lang = excluded.lang, created_at = now();
end;
$$;

grant execute on function public.save_push_token(text, text, jsonb, text) to authenticated;


-- ── Live updates for the new data ───────────────────────────────────────────

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'menu_items'
  ) then
    alter publication supabase_realtime add table public.menu_items;
  end if;
end $$;


-- ── Restaurant managers set their own opening hours ─────────────────────────
-- (Only super admins may edit the rest of a restaurant.)

create or replace function public.set_opening_hours(p_restaurant_id text, p_hours jsonb)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not (public.is_admin() or public.manages_restaurant(p_restaurant_id)) then
    raise exception 'Only this restaurant''s manager can change its hours';
  end if;
  if p_hours is not null and jsonb_typeof(p_hours) <> 'object' then
    raise exception 'Invalid hours';
  end if;
  update public.restaurants set opening_hours = p_hours where id = p_restaurant_id;
end;
$$;

grant execute on function public.set_opening_hours(text, jsonb) to authenticated;
