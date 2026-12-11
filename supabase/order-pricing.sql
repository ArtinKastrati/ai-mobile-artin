-- ════════════════════════════════════════════════════════════════════════════
-- FoodRush — server-side order pricing
-- Run this ONCE in Supabase Dashboard → SQL Editor → New query → Run,
-- after supabase/launch-features.sql. Safe to run again.
--
-- From now on the database, not the app, decides what an order costs:
--   • dish and option prices come from the menu
--   • promo codes live in a table and work once per customer
--   • the order text the kitchen sees is rebuilt from the real dish names
--   • if the app showed a different total, the order is refused
--     (PRICE_CHANGED) so a customer never pays an amount they didn't see
-- ════════════════════════════════════════════════════════════════════════════


-- ── Promo codes ─────────────────────────────────────────────────────────────

create table if not exists public.promo_codes (
  code text primary key check (code = upper(code)),
  kind text not null check (kind in ('percent', 'free_delivery')),
  value numeric not null default 0 check (value >= 0 and value <= 100),
  active boolean not null default true,
  expires_at timestamptz,
  once_per_customer boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.promo_codes enable row level security;

drop policy if exists "Read active promo codes" on public.promo_codes;
create policy "Read active promo codes" on public.promo_codes
  for select using (active or public.is_admin());

drop policy if exists "Admins manage promo codes" on public.promo_codes;
create policy "Admins manage promo codes" on public.promo_codes
  for all using (public.is_admin()) with check (public.is_admin());

insert into public.promo_codes (code, kind, value) values
  ('FAST20', 'percent', 20),
  ('FREE', 'free_delivery', 0)
on conflict (code) do nothing;


-- ── The price of an order ───────────────────────────────────────────────────
-- Returns { subtotal, delivery, discount, total, items: [text], items_raw: [...] }
-- or raises an error whose message starts with a code the app understands:
--   EMPTY, RESTAURANT, ITEM, QUANTITY, OPTIONS, MIN_ORDER,
--   PROMO_INVALID, PROMO_USED, CREDIT

create or replace function public.price_order(
  p_user uuid,
  p_restaurant_id text,
  p_items jsonb,
  p_promo text
)
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  rest record;
  dish record;
  it jsonb;
  sel jsonb;
  grp jsonb;
  choice jsonb;
  qty int;
  unit numeric;
  note text;
  names text;
  subtotal numeric := 0;
  delivery numeric;
  discount numeric := 0;
  promo record;
  v_code text := upper(trim(coalesce(p_promo, '')));
  lines text[] := '{}';
  raw jsonb := '[]'::jsonb;
  clean_mods jsonb;
  picked int;
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'EMPTY: the basket is empty';
  end if;

  select delivery_fee, min_order into rest from public.restaurants where id = p_restaurant_id;
  if not found then
    raise exception 'RESTAURANT: restaurant not found';
  end if;
  delivery := coalesce(rest.delivery_fee, 0);

  for it in select * from jsonb_array_elements(p_items) loop
    qty := nullif(it ->> 'quantity', '')::int;
    if qty is null or qty < 1 or qty > 50 then
      raise exception 'QUANTITY: quantity must be 1–50';
    end if;

    select id, name, price, modifier_groups into dish
    from public.menu_items
    where id = it ->> 'menuItemId' and restaurant_id = p_restaurant_id;
    if not found then
      raise exception 'ITEM: a dish is not on this restaurant''s menu';
    end if;

    -- options: prices come from the menu, never from the app
    unit := coalesce(dish.price, 0);
    clean_mods := '[]'::jsonb;
    names := null;
    for sel in select * from jsonb_array_elements(coalesce(it -> 'selectedModifiers', '[]'::jsonb)) loop
      select t.x into grp from jsonb_array_elements(coalesce(dish.modifier_groups, '[]'::jsonb)) as t(x)
      where t.x ->> 'title' = sel ->> 'groupTitle' limit 1;
      if grp is null then
        raise exception 'OPTIONS: unknown option group';
      end if;
      select t.x into choice from jsonb_array_elements(coalesce(grp -> 'choices', '[]'::jsonb)) as t(x)
      where t.x ->> 'name' = sel ->> 'choiceName' limit 1;
      if choice is null then
        raise exception 'OPTIONS: unknown option';
      end if;
      unit := unit + coalesce((choice ->> 'price')::numeric, 0);
      clean_mods := clean_mods || jsonb_build_array(jsonb_build_object(
        'groupTitle', grp ->> 'title',
        'choiceName', choice ->> 'name',
        'price', coalesce((choice ->> 'price')::numeric, 0)
      ));
      names := coalesce(names || ', ', '') || (choice ->> 'name');
    end loop;

    -- required groups need a choice; single-choice groups take at most one
    for grp in select * from jsonb_array_elements(coalesce(dish.modifier_groups, '[]'::jsonb)) loop
      select count(*) into picked from jsonb_array_elements(clean_mods) as t(x) where t.x ->> 'groupTitle' = grp ->> 'title';
      if coalesce((grp ->> 'required')::boolean, false) and picked = 0 then
        raise exception 'OPTIONS: a required option is missing';
      end if;
      if not coalesce((grp ->> 'multiSelect')::boolean, false) and picked > 1 then
        raise exception 'OPTIONS: too many choices for an option';
      end if;
    end loop;

    note := nullif(left(trim(coalesce(it ->> 'specialInstructions', '')), 200), '');
    subtotal := subtotal + unit * qty;
    lines := lines || (
      dish.name
      || coalesce(' (' || names || ')', '')
      || coalesce(' [Notes: ' || note || ']', '')
      || ' x' || qty
    );
    raw := raw || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object(
      'menuItemId', dish.id,
      'quantity', qty,
      'selectedModifiers', clean_mods,
      'specialInstructions', note
    )));
  end loop;

  subtotal := round(subtotal, 2);
  if subtotal < coalesce(rest.min_order, 0) then
    raise exception 'MIN_ORDER: below the minimum order';
  end if;

  -- promo codes and free-delivery credits
  if v_code = 'FREE_DELIVERY_CREDIT' then
    if not exists (select 1 from public.delivery_credits where user_id = p_user and used_order_id is null) then
      raise exception 'CREDIT: no free-delivery credit available';
    end if;
    delivery := 0;
  elsif v_code <> '' then
    select * into promo from public.promo_codes
    where promo_codes.code = v_code and active and (expires_at is null or expires_at > now());
    if not found then
      raise exception 'PROMO_INVALID: this code doesn''t exist or has expired';
    end if;
    if promo.once_per_customer and exists (
      select 1 from public.orders
      where user_id = p_user and upper(promo_code_used) = v_code and status <> 'cancelled'
    ) then
      raise exception 'PROMO_USED: you''ve already used this code';
    end if;
    if promo.kind = 'percent' then
      discount := round(subtotal * promo.value / 100, 2);
    else
      delivery := 0;
    end if;
  end if;

  return jsonb_build_object(
    'subtotal', subtotal,
    'delivery', delivery,
    'discount', discount,
    'total', greatest(0, round(subtotal + delivery - discount, 2)),
    'items', to_jsonb(lines),
    'items_raw', raw
  );
end;
$$;

-- Checkout asks for the price (and checks a promo code) before ordering.
create or replace function public.quote_order(p_restaurant_id text, p_items jsonb, p_promo text default null)
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  q jsonb;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  q := public.price_order(auth.uid(), p_restaurant_id, p_items, p_promo);
  return q - 'items' - 'items_raw';
end;
$$;

revoke execute on function public.price_order(uuid, text, jsonb, text) from public, anon, authenticated;
grant execute on function public.quote_order(text, jsonb, text) to authenticated;


-- ── Order checks (replaces the version in launch-features.sql) ──────────────

create or replace function public.check_new_order()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  hours jsonb;
  credit_id bigint;
  q jsonb;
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

  -- the price: worked out here from the menu, whatever the app sent
  q := public.price_order(new.user_id, new.restaurant_id, new.items_raw, new.promo_code_used);
  if new.total is null or abs(new.total - (q ->> 'total')::numeric) > 0.01 then
    raise exception 'PRICE_CHANGED: the price is now €%', (q ->> 'total');
  end if;
  new.total := (q ->> 'total')::numeric;
  new.discount_applied := nullif((q ->> 'discount')::numeric, 0);
  new.items := array(select jsonb_array_elements_text(q -> 'items'));
  new.items_raw := q -> 'items_raw';
  new.promo_code_used := nullif(upper(trim(coalesce(new.promo_code_used, ''))), '');

  -- free-delivery credit: used up by this order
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
