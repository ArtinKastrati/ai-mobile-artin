-- ════════════════════════════════════════════════════════════════════════════
-- FoodRush — smoother deliveries
-- Run this ONCE in Supabase Dashboard → SQL Editor → New query → Run,
-- after supabase/drivers.sql. Safe to run again.
--
-- Adds:
--   1. Preparation time: the restaurant says "ready in 15 min" when it starts
--      cooking and taps "Food is ready" when it is. Drivers time their arrival
--      and customers get a better arrival estimate.
--   2. Hand-over code: every order gets a 4-digit code that only its customer
--      can see. The driver types it in to finish the delivery (5 tries, then
--      the restaurant has to confirm instead).
--   3. Quick messages between the customer and the driver ("I'm outside",
--      "Leave it at the door"); ready-made texts only, no free chat.
--   4. Online / offline for drivers: only online drivers get new-delivery
--      alerts and can take orders.
-- ════════════════════════════════════════════════════════════════════════════


-- ── 1. Preparation time ─────────────────────────────────────────────────────

alter table public.orders add column if not exists prep_minutes int;
alter table public.orders add column if not exists ready_at timestamptz;       -- the restaurant's estimate
alter table public.orders add column if not exists food_ready_at timestamptz;  -- when it really was ready

-- Staff start cooking with an estimate (5–120 min).
create or replace function public.start_preparing(p_order_id text, p_minutes int)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  rid text;
  st text;
begin
  if p_minutes is null or p_minutes < 5 or p_minutes > 120 then
    raise exception 'PREP: pick between 5 and 120 minutes';
  end if;
  select restaurant_id, status into rid, st from public.orders where id = p_order_id;
  if rid is null then
    raise exception 'STEP: order not found';
  end if;
  if not (public.is_admin() or public.works_at_restaurant(rid)) then
    raise exception 'STAFF_ONLY: only the restaurant can do this';
  end if;
  if st not in ('pending', 'preparing') then
    raise exception 'STEP: this order is already on its way';
  end if;
  update public.orders
  set status = 'preparing',
      prep_minutes = p_minutes,
      ready_at = now() + make_interval(mins => p_minutes)
  where id = p_order_id;
end;
$$;

-- Staff say the food is ready for the driver.
create or replace function public.mark_food_ready(p_order_id text)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  rid text;
  st text;
begin
  select restaurant_id, status into rid, st from public.orders where id = p_order_id;
  if rid is null then
    raise exception 'STEP: order not found';
  end if;
  if not (public.is_admin() or public.works_at_restaurant(rid)) then
    raise exception 'STAFF_ONLY: only the restaurant can do this';
  end if;
  if st not in ('pending', 'preparing') then
    raise exception 'STEP: this order is already on its way';
  end if;
  update public.orders
  set status = 'preparing',
      food_ready_at = now(),
      ready_at = least(coalesce(ready_at, now()), now())
  where id = p_order_id;
end;
$$;

grant execute on function public.start_preparing(text, int) to authenticated;
grant execute on function public.mark_food_ready(text) to authenticated;


-- ── 2. Hand-over codes ──────────────────────────────────────────────────────
-- Kept in their own table so drivers (who can read the order) can't read the code.

create table if not exists public.order_handover (
  order_id text primary key references public.orders(id) on delete cascade,
  code     text not null,
  attempts int  not null default 0
);

alter table public.order_handover enable row level security;

drop policy if exists "Customers see their hand-over code" on public.order_handover;
create policy "Customers see their hand-over code" on public.order_handover
  for select using (
    public.is_admin() or exists (
      select 1 from public.orders o where o.id = order_id and o.user_id = auth.uid()
    )
  );
-- no write policies: codes are created by the trigger and checked by driver_delivered

create or replace function public.new_handover_code()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  insert into public.order_handover (order_id, code)
  values (new.id, lpad((floor(random() * 10000))::int::text, 4, '0'))
  on conflict (order_id) do nothing;
  return null;
end;
$$;

drop trigger if exists new_handover_code on public.orders;
create trigger new_handover_code
  after insert on public.orders
  for each row execute function public.new_handover_code();

-- orders that are still on their way get a code too
insert into public.order_handover (order_id, code)
select id, lpad((floor(random() * 10000))::int::text, 4, '0')
from public.orders
where status in ('pending', 'preparing', 'on_the_way')
on conflict (order_id) do nothing;

-- Finishing a delivery now needs the customer's code.
-- Returns 'ok', 'wrong' (try again) or 'locked' (5 wrong tries: the restaurant confirms instead).
drop function if exists public.driver_delivered(text);
create or replace function public.driver_delivered(p_order_id text, p_code text)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  h public.order_handover%rowtype;
begin
  if not exists (
    select 1 from public.orders
    where id = p_order_id and driver_id = auth.uid() and status = 'on_the_way'
  ) then
    raise exception 'STEP: pick the order up first';
  end if;

  select * into h from public.order_handover where order_id = p_order_id for update;
  if found then
    if h.attempts >= 5 then
      return 'locked';
    end if;
    if trim(coalesce(p_code, '')) <> h.code then
      update public.order_handover set attempts = attempts + 1 where order_id = p_order_id;
      return case when h.attempts + 1 >= 5 then 'locked' else 'wrong' end;
    end if;
  end if;

  update public.orders
  set status = 'delivered', delivered_at = now()
  where id = p_order_id;
  return 'ok';
end;
$$;

grant execute on function public.driver_delivered(text, text) to authenticated;


-- ── 3. Quick messages ───────────────────────────────────────────────────────

create table if not exists public.order_messages (
  id         bigserial primary key,
  order_id   text not null references public.orders(id) on delete cascade,
  sender     text not null check (sender in ('customer', 'driver')),
  kind       text not null,
  created_at timestamptz not null default now()
);
create index if not exists order_messages_order_idx on public.order_messages (order_id, created_at);

alter table public.order_messages enable row level security;

drop policy if exists "See messages of your order" on public.order_messages;
create policy "See messages of your order" on public.order_messages
  for select using (
    public.is_admin() or exists (
      select 1 from public.orders o
      where o.id = order_id
        and (o.user_id = auth.uid() or o.driver_id = auth.uid() or public.works_at_restaurant(o.restaurant_id))
    )
  );
-- no insert policy: messages go through send_order_message

create or replace function public.send_order_message(p_order_id text, p_kind text)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  o public.orders%rowtype;
  who text;
begin
  select * into o from public.orders where id = p_order_id;
  if o.id is null or o.driver_id is null or o.status not in ('pending', 'preparing', 'on_the_way') then
    raise exception 'STEP: messages are for deliveries in progress';
  end if;
  if o.user_id = auth.uid() then
    who := 'customer';
    if p_kind not in ('coming_down', 'leave_at_door', 'ring_bell', 'wait_two') then
      raise exception 'MESSAGE: unknown message';
    end if;
  elsif o.driver_id = auth.uid() then
    who := 'driver';
    if p_kind not in ('at_restaurant', 'arrived', 'running_late', 'cant_find') then
      raise exception 'MESSAGE: unknown message';
    end if;
  else
    raise exception 'STEP: this is not your delivery';
  end if;
  if (select count(*) from public.order_messages where order_id = p_order_id and sender = who) >= 20 then
    raise exception 'MESSAGE: too many messages';
  end if;
  insert into public.order_messages (order_id, sender, kind) values (p_order_id, who, p_kind);
end;
$$;

grant execute on function public.send_order_message(text, text) to authenticated;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'order_messages'
  ) then
    alter publication supabase_realtime add table public.order_messages;
  end if;
end $$;


-- ── 4. Drivers online / offline ─────────────────────────────────────────────

alter table public.profiles add column if not exists driver_online boolean not null default false;

create or replace function public.set_driver_online(p_online boolean)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_driver() then
    raise exception 'DRIVER_ONLY: only drivers can go online';
  end if;
  update public.profiles set driver_online = coalesce(p_online, false) where id = auth.uid();
end;
$$;

grant execute on function public.set_driver_online(boolean) to authenticated;

-- Taking a delivery now needs the driver to be online (replaces drivers.sql's version).
create or replace function public.accept_delivery(p_order_id text)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  me text;
  online boolean;
  n int;
begin
  if not public.is_driver() then
    raise exception 'DRIVER_ONLY: only drivers can take deliveries';
  end if;
  select coalesce(nullif(split_part(trim(full_name), ' ', 1), ''), 'Driver'), driver_online
  into me, online
  from public.profiles where id = auth.uid();
  if not online then
    raise exception 'OFFLINE: go online to take deliveries';
  end if;
  if exists (
    select 1 from public.orders
    where driver_id = auth.uid() and status in ('pending', 'preparing', 'on_the_way')
  ) then
    raise exception 'BUSY: finish your current delivery first';
  end if;

  update public.orders
  set driver_id = auth.uid(), driver_name = me, accepted_at = now()
  where id = p_order_id
    and driver_id is null
    and status in ('pending', 'preparing')
    and (scheduled_for is null or scheduled_for < now() + interval '30 minutes');
  get diagnostics n = row_count;
  if n = 0 then
    raise exception 'TAKEN: this delivery is no longer available';
  end if;
end;
$$;
