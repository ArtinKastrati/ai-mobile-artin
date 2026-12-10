-- FoodRush: Order Together (live group baskets)
-- Run once in the Supabase SQL editor, after security-fix.sql and realtime.sql.
-- Safe to run again.
--
-- A host starts a group for one restaurant and shares a short code/link.
-- Friends join with the code and add their own dishes; everyone sees the
-- basket update live. Only members can see a group, people can only add or
-- remove their own dishes (the host can remove any), and only the host can
-- check out.

-- ── Tables ──────────────────────────────────────────────────────────────────
create table if not exists public.group_orders (
  id            text primary key,                       -- share code, e.g. 7KQ2MX
  host_id       uuid not null references auth.users(id) on delete cascade,
  host_name     text not null,
  restaurant_id text not null references public.restaurants(id) on delete cascade,
  status        text not null default 'open' check (status in ('open', 'ordered', 'closed')),
  order_id      text,
  created_at    timestamptz not null default now()
);

create table if not exists public.group_order_members (
  group_id   text not null references public.group_orders(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  user_name  text not null,
  joined_at  timestamptz not null default now(),
  primary key (group_id, user_id)
);

create table if not exists public.group_order_items (
  id                   uuid primary key default gen_random_uuid(),
  group_id             text not null references public.group_orders(id) on delete cascade,
  user_id              uuid not null references auth.users(id) on delete cascade,
  user_name            text not null,
  menu_item_id         text not null references public.menu_items(id) on delete cascade,
  quantity             int  not null check (quantity between 1 and 20),
  selected_modifiers   jsonb,
  special_instructions text check (char_length(special_instructions) <= 200),
  created_at           timestamptz not null default now()
);

create index if not exists group_order_items_group_idx on public.group_order_items (group_id);

-- ── Helpers ─────────────────────────────────────────────────────────────────
create or replace function public.is_group_member(gid text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.group_order_members m where m.group_id = gid and m.user_id = auth.uid());
$$;

create or replace function public.is_group_host(gid text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.group_orders g where g.id = gid and g.host_id = auth.uid());
$$;

create or replace function public.is_group_open(gid text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.group_orders g where g.id = gid and g.status = 'open');
$$;

-- Start a group: returns the new share code. The host joins automatically.
create or replace function public.create_group_order(p_restaurant_id text, p_name text)
returns text language plpgsql security definer set search_path = public as $$
declare
  alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  code text;
  i int;
begin
  if auth.uid() is null then raise exception 'Sign in to start a group order'; end if;
  if not exists (select 1 from public.restaurants where id = p_restaurant_id) then
    raise exception 'Restaurant not found';
  end if;
  loop
    code := '';
    for i in 1..6 loop
      code := code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.group_orders where id = code);
  end loop;

  insert into public.group_orders (id, host_id, host_name, restaurant_id)
  values (code, auth.uid(), left(coalesce(nullif(trim(p_name), ''), 'Host'), 40), p_restaurant_id);
  insert into public.group_order_members (group_id, user_id, user_name)
  values (code, auth.uid(), left(coalesce(nullif(trim(p_name), ''), 'Host'), 40));
  return code;
end $$;

-- Join with a code (idempotent). Returns false if the code doesn't exist.
create or replace function public.join_group_order(p_code text, p_name text)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Sign in to join a group order'; end if;
  if not exists (select 1 from public.group_orders where id = upper(p_code)) then
    return false;
  end if;
  insert into public.group_order_members (group_id, user_id, user_name)
  values (upper(p_code), auth.uid(), left(coalesce(nullif(trim(p_name), ''), 'Guest'), 40))
  on conflict (group_id, user_id) do nothing;
  return true;
end $$;

-- ── Row level security ─────────────────────────────────────────────────────
alter table public.group_orders        enable row level security;
alter table public.group_order_members enable row level security;
alter table public.group_order_items   enable row level security;

drop policy if exists "Members read group"        on public.group_orders;
drop policy if exists "Host updates group"         on public.group_orders;
drop policy if exists "Members read members"       on public.group_order_members;
drop policy if exists "Members leave"              on public.group_order_members;
drop policy if exists "Members read items"         on public.group_order_items;
drop policy if exists "Members add own items"      on public.group_order_items;
drop policy if exists "Members change own items"   on public.group_order_items;
drop policy if exists "Owner or host remove items" on public.group_order_items;

create policy "Members read group" on public.group_orders
  for select using (public.is_group_member(id));
create policy "Host updates group" on public.group_orders
  for update using (host_id = auth.uid()) with check (host_id = auth.uid());

create policy "Members read members" on public.group_order_members
  for select using (public.is_group_member(group_id));
create policy "Members leave" on public.group_order_members
  for delete using (user_id = auth.uid());

create policy "Members read items" on public.group_order_items
  for select using (public.is_group_member(group_id));
create policy "Members add own items" on public.group_order_items
  for insert with check (user_id = auth.uid() and public.is_group_member(group_id) and public.is_group_open(group_id));
create policy "Members change own items" on public.group_order_items
  for update using (user_id = auth.uid() and public.is_group_open(group_id))
  with check (user_id = auth.uid());
create policy "Owner or host remove items" on public.group_order_items
  for delete using ((user_id = auth.uid() or public.is_group_host(group_id)) and public.is_group_open(group_id));

grant execute on function public.create_group_order(text, text) to authenticated;
grant execute on function public.join_group_order(text, text) to authenticated;

-- ── Live updates ────────────────────────────────────────────────────────────
do $$
declare t text;
begin
  foreach t in array array['group_orders', 'group_order_members', 'group_order_items'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
