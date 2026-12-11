-- ════════════════════════════════════════════════════════════════════════════
-- FoodRush — drivers and live delivery tracking
-- Run this ONCE in Supabase Dashboard → SQL Editor → New query → Run,
-- after supabase/order-pricing.sql. Safe to run again.
--
-- Adds:
--   • a 'driver' role. Drivers form one shared pool: any driver can take any
--     restaurant's order, and the first to accept gets it.
--   • map positions for restaurants, saved addresses and orders
--   • the driver's live position for an active delivery. Only the customer,
--     the driver, that restaurant's staff and admins can see it, and it is
--     deleted as soon as the order is delivered or cancelled.
-- Drivers never write to orders directly: they use the functions below, and
-- the order trigger only lets them take a free order and move their own one
-- along (picked up → delivered).
-- ════════════════════════════════════════════════════════════════════════════


-- ── 1. The driver role ──────────────────────────────────────────────────────

do $$
declare c text;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'public.profiles'::regclass and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%role%'
  loop
    execute format('alter table public.profiles drop constraint %I', c);
  end loop;
end $$;

alter table public.profiles add constraint profiles_role_check
  check (role in ('client', 'admin', 'restaurant_admin', 'employee', 'driver'));

create or replace function public.is_driver()
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'driver');
$$;


-- ── 2. Map positions ────────────────────────────────────────────────────────

alter table public.restaurants    add column if not exists lat double precision;
alter table public.restaurants    add column if not exists lng double precision;
alter table public.user_addresses add column if not exists lat double precision;
alter table public.user_addresses add column if not exists lng double precision;
alter table public.orders         add column if not exists address_lat double precision;
alter table public.orders         add column if not exists address_lng double precision;

-- Starting positions in Prishtina for the seeded restaurants (only where none is set;
-- admins can move each pin in the dashboard).
update public.restaurants r set lat = v.lat, lng = v.lng
from (values
  ('1', 42.6597, 21.1620), ('2', 42.6648, 21.1590), ('3', 42.6560, 21.1680),
  ('4', 42.6673, 21.1712), ('5', 42.6612, 21.1550), ('6', 42.6635, 21.1660),
  ('7', 42.6585, 21.1745), ('8', 42.6700, 21.1600), ('9', 42.6540, 21.1580),
  ('10', 42.6690, 21.1780), ('11', 42.6620, 21.1490), ('12', 42.6510, 21.1720)
) as v(id, lat, lng)
where r.id = v.id and r.lat is null;


-- ── 3. Who delivers an order ────────────────────────────────────────────────

alter table public.orders add column if not exists driver_id uuid references auth.users(id);
alter table public.orders add column if not exists driver_name text;
alter table public.orders add column if not exists accepted_at timestamptz;
alter table public.orders add column if not exists picked_up_at timestamptz;
alter table public.orders add column if not exists delivered_at timestamptz;
create index if not exists orders_driver_idx on public.orders (driver_id);

-- Drivers see orders waiting for a driver (not those scheduled far ahead) and their own.
drop policy if exists "Drivers see open and own deliveries" on public.orders;
create policy "Drivers see open and own deliveries" on public.orders
  for select using (
    public.is_driver() and (
      driver_id = auth.uid()
      or (
        driver_id is null
        and status in ('pending', 'preparing')
        and (scheduled_for is null or scheduled_for < now() + interval '30 minutes')
      )
    )
  );


-- ── 4. Order protection, now with drivers ───────────────────────────────────
-- Replaces the version in security-fix.sql.

create or replace function public.protect_order_fields()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  driver_fields text[] := array['status', 'driver_id', 'driver_name', 'accepted_at', 'picked_up_at', 'delivered_at'];
begin
  if not public.is_app_request() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.status := 'pending';
    new.reviewed := false;
    new.driver_id := null;
    new.driver_name := null;
    new.accepted_at := null;
    new.picked_up_at := null;
    new.delivered_at := null;
    return new;
  end if;

  if public.is_admin() or public.works_at_restaurant(old.restaurant_id) then
    -- staff may change status only; the order contents and its driver stay as they are
    if new.user_id is distinct from old.user_id
       or new.restaurant_id is distinct from old.restaurant_id
       or new.total is distinct from old.total
       or new.items is distinct from old.items
       or new.items_raw is distinct from old.items_raw
       or new.address_lat is distinct from old.address_lat
       or new.address_lng is distinct from old.address_lng
       or (not public.is_admin() and (
            new.driver_id is distinct from old.driver_id
            or new.driver_name is distinct from old.driver_name)) then
      raise exception 'Order contents cannot be changed';
    end if;
    return new;
  end if;

  if public.is_driver() then
    -- nothing but the driver fields may change
    if (to_jsonb(new) - driver_fields) is distinct from (to_jsonb(old) - driver_fields) then
      raise exception 'Drivers can only update the delivery';
    end if;
    -- taking a free order
    if old.driver_id is null then
      if new.driver_id is distinct from auth.uid() or old.status not in ('pending', 'preparing')
         or new.status is distinct from old.status then
        raise exception 'TAKEN: this delivery is no longer available';
      end if;
      return new;
    end if;
    -- moving your own order along
    if old.driver_id is distinct from auth.uid() or new.driver_id is distinct from old.driver_id then
      raise exception 'This is not your delivery';
    end if;
    if new.status is distinct from old.status and not (
         (old.status in ('pending', 'preparing') and new.status = 'on_the_way')
      or (old.status = 'on_the_way' and new.status = 'delivered')
    ) then
      raise exception 'That step is not allowed';
    end if;
    return new;
  end if;

  -- customer: only the reviewed flag may change
  if (to_jsonb(new) - 'reviewed') is distinct from (to_jsonb(old) - 'reviewed') then
    raise exception 'You can only mark your order as reviewed';
  end if;
  return new;
end;
$$;

drop trigger if exists protect_order_fields on public.orders;
create trigger protect_order_fields
  before insert or update on public.orders
  for each row execute function public.protect_order_fields();


-- ── 5. Driver actions ───────────────────────────────────────────────────────

-- Take a free order. The first driver wins; everyone else gets TAKEN.
create or replace function public.accept_delivery(p_order_id text)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  me text;
  n int;
begin
  if not public.is_driver() then
    raise exception 'DRIVER_ONLY: only drivers can take deliveries';
  end if;
  if exists (
    select 1 from public.orders
    where driver_id = auth.uid() and status in ('pending', 'preparing', 'on_the_way')
  ) then
    raise exception 'BUSY: finish your current delivery first';
  end if;

  select coalesce(nullif(split_part(trim(full_name), ' ', 1), ''), 'Driver') into me
  from public.profiles where id = auth.uid();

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

create or replace function public.driver_picked_up(p_order_id text)
returns void
language plpgsql security definer set search_path = public
as $$
declare n int;
begin
  update public.orders
  set status = 'on_the_way', picked_up_at = now()
  where id = p_order_id and driver_id = auth.uid() and status in ('pending', 'preparing');
  get diagnostics n = row_count;
  if n = 0 then
    raise exception 'STEP: this delivery cannot be picked up now';
  end if;
end;
$$;

create or replace function public.driver_delivered(p_order_id text)
returns void
language plpgsql security definer set search_path = public
as $$
declare n int;
begin
  update public.orders
  set status = 'delivered', delivered_at = now()
  where id = p_order_id and driver_id = auth.uid() and status = 'on_the_way';
  get diagnostics n = row_count;
  if n = 0 then
    raise exception 'STEP: pick the order up first';
  end if;
end;
$$;

grant execute on function public.accept_delivery(text) to authenticated;
grant execute on function public.driver_picked_up(text) to authenticated;
grant execute on function public.driver_delivered(text) to authenticated;


-- ── 6. Live driver position ─────────────────────────────────────────────────

create table if not exists public.driver_locations (
  order_id   text primary key references public.orders(id) on delete cascade,
  driver_id  uuid not null references auth.users(id) on delete cascade,
  lat        double precision not null,
  lng        double precision not null,
  heading    double precision,
  updated_at timestamptz not null default now()
);

alter table public.driver_locations enable row level security;

drop policy if exists "See the driver of your order" on public.driver_locations;
create policy "See the driver of your order" on public.driver_locations
  for select using (
    public.is_admin() or driver_id = auth.uid() or exists (
      select 1 from public.orders o
      where o.id = order_id
        and (o.user_id = auth.uid() or public.works_at_restaurant(o.restaurant_id))
    )
  );
-- no insert/update/delete policies: positions are written by update_driver_location only

create or replace function public.update_driver_location(
  p_order_id text, p_lat double precision, p_lng double precision, p_heading double precision default null
)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if p_lat is null or p_lng is null or abs(p_lat) > 90 or abs(p_lng) > 180 then
    raise exception 'LOCATION: invalid position';
  end if;
  if not exists (
    select 1 from public.orders
    where id = p_order_id and driver_id = auth.uid() and status in ('pending', 'preparing', 'on_the_way')
  ) then
    raise exception 'STEP: no active delivery';
  end if;
  insert into public.driver_locations (order_id, driver_id, lat, lng, heading, updated_at)
  values (p_order_id, auth.uid(), p_lat, p_lng, p_heading, now())
  on conflict (order_id) do update
    set lat = excluded.lat, lng = excluded.lng, heading = excluded.heading, updated_at = now();
end;
$$;

grant execute on function public.update_driver_location(text, double precision, double precision, double precision) to authenticated;

-- No location history: the position goes as soon as the delivery ends.
create or replace function public.clear_driver_location()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if new.status in ('delivered', 'cancelled') and new.status is distinct from old.status then
    delete from public.driver_locations where order_id = new.id;
  end if;
  return null;
end;
$$;

drop trigger if exists clear_driver_location on public.orders;
create trigger clear_driver_location
  after update on public.orders
  for each row execute function public.clear_driver_location();

-- Live updates for the customer's map
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'driver_locations'
  ) then
    alter publication supabase_realtime add table public.driver_locations;
  end if;
end $$;
