-- ════════════════════════════════════════════════════════════════════════════
-- FoodRush — security fix for an existing database
-- Run this ONCE in Supabase Dashboard → SQL Editor → New query → Run.
-- It is safe to run again: every statement replaces what it creates.
--
-- What it fixes:
--   1. Users could make themselves admin (role column was editable by owner)
--   2. Restaurants / menu items had RLS off → anyone could edit or delete them
--   3. Reviews could be posted with any user_id / name
--   4. Users could change status / total of their own orders
--   5. Restaurant managers & employees could not see their restaurant's orders
--   6. Restaurant rating / review count is now kept in sync by the database
-- ════════════════════════════════════════════════════════════════════════════


-- ── Helper functions (security definer so they can read profiles under RLS) ──

create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

-- true when the signed-in user is restaurant_admin of restaurant `rid`
create or replace function public.manages_restaurant(rid text)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'restaurant_admin' and restaurant_id = rid
  );
$$;

-- true when the signed-in user is restaurant_admin OR employee of restaurant `rid`
create or replace function public.works_at_restaurant(rid text)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role in ('restaurant_admin', 'employee') and restaurant_id = rid
  );
$$;

-- true when the request comes from the app (anon or signed-in user),
-- false when it comes from the SQL editor / service role.
create or replace function public.is_app_request()
returns boolean
language sql stable
as $$
  select coalesce(auth.role(), '') in ('anon', 'authenticated');
$$;


-- ── 1. Profiles: only admins may change role / restaurant_id ─────────────────

create or replace function public.protect_profile_fields()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_app_request() or public.is_admin() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.role := 'client';
    new.restaurant_id := null;
  elsif new.role is distinct from old.role
     or new.restaurant_id is distinct from old.restaurant_id then
    raise exception 'Only admins can change roles';
  end if;
  return new;
end;
$$;

drop trigger if exists protect_profile_fields on public.profiles;
create trigger protect_profile_fields
  before insert or update on public.profiles
  for each row execute function public.protect_profile_fields();


-- ── 2. Restaurants: public read, admin-only write ───────────────────────────

alter table public.restaurants enable row level security;

drop policy if exists "Public read restaurants" on public.restaurants;
drop policy if exists "Admins insert restaurants" on public.restaurants;
drop policy if exists "Admins update restaurants" on public.restaurants;
drop policy if exists "Admins delete restaurants" on public.restaurants;

create policy "Public read restaurants" on public.restaurants
  for select using (true);
create policy "Admins insert restaurants" on public.restaurants
  for insert with check (public.is_admin());
create policy "Admins update restaurants" on public.restaurants
  for update using (public.is_admin()) with check (public.is_admin());
create policy "Admins delete restaurants" on public.restaurants
  for delete using (public.is_admin());


-- ── 2b. Menu items: public read, admin or that restaurant's manager may write ─

alter table public.menu_items enable row level security;

drop policy if exists "Public read menu items" on public.menu_items;
drop policy if exists "Managers insert menu items" on public.menu_items;
drop policy if exists "Managers update menu items" on public.menu_items;
drop policy if exists "Managers delete menu items" on public.menu_items;

create policy "Public read menu items" on public.menu_items
  for select using (true);
create policy "Managers insert menu items" on public.menu_items
  for insert with check (public.is_admin() or public.manages_restaurant(restaurant_id));
create policy "Managers update menu items" on public.menu_items
  for update using (public.is_admin() or public.manages_restaurant(restaurant_id))
  with check (public.is_admin() or public.manages_restaurant(restaurant_id));
create policy "Managers delete menu items" on public.menu_items
  for delete using (public.is_admin() or public.manages_restaurant(restaurant_id));


-- ── 3. Reviews: signed-in users post as themselves only ─────────────────────

drop policy if exists "Anyone can insert reviews" on public.reviews;
drop policy if exists "Users insert own reviews" on public.reviews;
drop policy if exists "Admins delete reviews" on public.reviews;

create policy "Users insert own reviews" on public.reviews
  for insert with check (auth.uid() is not null and auth.uid() = user_id);
create policy "Admins delete reviews" on public.reviews
  for delete using (public.is_admin());

alter table public.reviews drop constraint if exists reviews_rating_range;
alter table public.reviews add constraint reviews_rating_range check (rating between 1 and 5);


-- ── 6. Restaurant rating / review_count kept in sync from the reviews table ──

create or replace function public.refresh_restaurant_rating(rid text)
returns void
language sql security definer set search_path = public
as $$
  update public.restaurants r
  set rating = coalesce((select round(avg(rating)::numeric, 1) from public.reviews where restaurant_id = rid), 0),
      review_count = (select count(*) from public.reviews where restaurant_id = rid)
  where r.id = rid;
$$;

create or replace function public.on_review_change()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if tg_op in ('INSERT', 'UPDATE') then
    perform public.refresh_restaurant_rating(new.restaurant_id);
  end if;
  if tg_op in ('DELETE', 'UPDATE') then
    perform public.refresh_restaurant_rating(old.restaurant_id);
  end if;
  return null;
end;
$$;

drop trigger if exists on_review_change on public.reviews;
create trigger on_review_change
  after insert or update or delete on public.reviews
  for each row execute function public.on_review_change();

-- one-time sync so the counts shown match the reviews that really exist
select public.refresh_restaurant_rating(id) from public.restaurants;


-- ── 4 & 5. Orders ───────────────────────────────────────────────────────────

drop policy if exists "Users see own orders" on public.orders;
drop policy if exists "Users insert own orders" on public.orders;
drop policy if exists "Users update own orders" on public.orders;

create policy "Users see own orders" on public.orders
  for select using (
    auth.uid() = user_id or public.is_admin() or public.works_at_restaurant(restaurant_id)
  );

create policy "Users insert own orders" on public.orders
  for insert with check (auth.uid() = user_id);

create policy "Users update own orders" on public.orders
  for update using (
    auth.uid() = user_id or public.is_admin() or public.works_at_restaurant(restaurant_id)
  );

-- New orders always start as 'pending' and unreviewed.
-- Customers may only mark their own order as reviewed; status and everything
-- else can only be changed by admins or staff of that restaurant.
create or replace function public.protect_order_fields()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_app_request() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.status := 'pending';
    new.reviewed := false;
    return new;
  end if;

  if public.is_admin() or public.works_at_restaurant(old.restaurant_id) then
    -- staff may change status only; the order contents stay as placed
    if new.user_id is distinct from old.user_id
       or new.restaurant_id is distinct from old.restaurant_id
       or new.total is distinct from old.total
       or new.items is distinct from old.items
       or new.items_raw is distinct from old.items_raw then
      raise exception 'Order contents cannot be changed';
    end if;
    return new;
  end if;

  -- customer: only the reviewed flag may change
  if new.status is distinct from old.status
     or new.total is distinct from old.total
     or new.user_id is distinct from old.user_id
     or new.restaurant_id is distinct from old.restaurant_id
     or new.items is distinct from old.items
     or new.items_raw is distinct from old.items_raw
     or new.discount_applied is distinct from old.discount_applied
     or new.promo_code_used is distinct from old.promo_code_used
     or new.payment_method is distinct from old.payment_method
     or new.address_label is distinct from old.address_label
     or new.address_details is distinct from old.address_details
     or new.date is distinct from old.date then
    raise exception 'You can only mark your order as reviewed';
  end if;
  return new;
end;
$$;

drop trigger if exists protect_order_fields on public.orders;
create trigger protect_order_fields
  before insert or update on public.orders
  for each row execute function public.protect_order_fields();
