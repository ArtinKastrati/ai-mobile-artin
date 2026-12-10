-- FoodRush: live order updates
-- Run once in the Supabase SQL editor (after security-fix.sql).
--
-- Turns on Supabase Realtime for the orders table, so a customer's app hears
-- status changes (Preparing, On the way, Delivered…) the moment the restaurant
-- makes them. Realtime follows the same row-level security rules as normal
-- reads: customers only receive changes to their own orders.

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'orders'
  ) then
    alter publication supabase_realtime add table public.orders;
  end if;
end $$;
