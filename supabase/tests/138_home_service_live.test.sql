-- Home Service's four tables tell the salon's phones when something changed (migration 196), as the other tables do.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(4);
select has_trigger('public', t, t || '_broadcast', t || ' is announced')
from unnest(array['service_areas', 'home_visits', 'stylist_cash', 'customer_addresses']) t;
select * from finish();
rollback;
