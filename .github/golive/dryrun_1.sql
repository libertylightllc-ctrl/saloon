-- Dry run of step 1 (20261220000171_release31_kinds.sql): everything in one
-- transaction, checked, then rolled back by a forced error. Nothing stays.
begin isolation level repeatable read;
create temp table _fp as select
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.sales t) as fp_sales,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.sale_lines t) as fp_sale_lines,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.sale_payments t) as fp_sale_payments,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.refunds t) as fp_refunds,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.journal_entries t) as fp_journal_entries,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.journal_lines t) as fp_journal_lines,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.stock_movements t) as fp_stock_movements,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.loyalty_entries t) as fp_loyalty_entries,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['number']::text[])::text, ',' order by t.id::text)), '') from public.customers t) as fp_customers,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['services_checked_at']::text[])::text, ',' order by t.id::text)), '') from public.businesses t) as fp_businesses,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.services t) as fp_services,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['points_earn', 'points_earn_minor']::text[])::text, ',' order by t.business_id::text)), '') from public.loyalty_settings t) as fp_loyalty_settings,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.business_id::text || t.service_id::text)), '') from public.loyalty_services t) as fp_loyalty_services,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['daily_limit', 'joining_fee_minor', 'max_pause_days', 'min_months', 'terms']::text[])::text, ',' order by t.id::text)), '') from public.memberships t) as fp_memberships,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['daily_limit', 'joining_fee_minor', 'max_pause_days', 'min_months', 'notes', 'terms']::text[])::text, ',' order by t.id::text)), '') from public.customer_memberships t) as fp_customer_memberships,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.membership_periods t) as fp_membership_periods,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.packages t) as fp_packages,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.customer_packages t) as fp_customer_packages,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.gift_cards t) as fp_gift_cards,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.audit_log t) as fp_audit_log;
create temp table _acl as select p.proname, p.proacl::text from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('');
-- Release 3.1 (Arafath's brief of 20 Dec 2026, part H 31): a membership's joining fee, charged once with its first
-- month, is its own kind of sale line. On its own file, because a new enum value can't be used in the transaction that
-- adds it (as with migration 165).
alter type public.sale_line_kind add value if not exists 'joining_fee';


do $dry$
declare d text; j jsonb;
begin

  if exists (select 1 from _acl a join pg_proc p on p.proname = a.proname and p.pronamespace = 'public'::regnamespace
             where p.proacl::text is distinct from a.proacl) then
    raise exception 'who may call a replaced function changed';
  end if;
  if exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('')
             and ((p.prosecdef and has_function_privilege('anon', p.oid, 'execute') and p.proname in (''))
                  or not coalesce(p.proconfig, '{}') @> array['search_path=public'])) then
    raise exception 'a new function with the database''s rights callable without signing in, or without a fixed search path';
  end if;
  select to_jsonb(a) into j from (select
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.sales t) as fp_sales,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.sale_lines t) as fp_sale_lines,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.sale_payments t) as fp_sale_payments,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.refunds t) as fp_refunds,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.journal_entries t) as fp_journal_entries,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.journal_lines t) as fp_journal_lines,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.stock_movements t) as fp_stock_movements,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.loyalty_entries t) as fp_loyalty_entries,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['number']::text[])::text, ',' order by t.id::text)), '') from public.customers t) as fp_customers,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['services_checked_at']::text[])::text, ',' order by t.id::text)), '') from public.businesses t) as fp_businesses,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.services t) as fp_services,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['points_earn', 'points_earn_minor']::text[])::text, ',' order by t.business_id::text)), '') from public.loyalty_settings t) as fp_loyalty_settings,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.business_id::text || t.service_id::text)), '') from public.loyalty_services t) as fp_loyalty_services,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['daily_limit', 'joining_fee_minor', 'max_pause_days', 'min_months', 'terms']::text[])::text, ',' order by t.id::text)), '') from public.memberships t) as fp_memberships,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['daily_limit', 'joining_fee_minor', 'max_pause_days', 'min_months', 'notes', 'terms']::text[])::text, ',' order by t.id::text)), '') from public.customer_memberships t) as fp_customer_memberships,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.membership_periods t) as fp_membership_periods,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.packages t) as fp_packages,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.customer_packages t) as fp_customer_packages,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.gift_cards t) as fp_gift_cards,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.audit_log t) as fp_audit_log) a;
  select string_agg(k, ', ') into d from _fp b, jsonb_each_text(to_jsonb(b)) e(k, v) where v is distinct from j ->> k;
  if d is not null then
    raise exception 'existing rows changed: %', d;
  end if;
  if (select count(*) from pg_enum e join pg_type t on t.oid = e.enumtypid where t.typname = 'sale_line_kind' and e.enumlabel = 'joining_fee') <> 1 then raise exception 'the joining_fee line kind is not there'; end if;
  raise exception 'DRY RUN OK, ROLLING BACK: step 1, 0 functions as in the repo (0 replaced, keeping who may call them; 0 new, none with the database''s rights callable without signing in but public_card), no existing row changed in sales, sale_lines, sale_payments, refunds, journal_entries, journal_lines, stock_movements, loyalty_entries, customers, businesses, services, loyalty_settings, loyalty_services, memberships, customer_memberships, membership_periods, packages, customer_packages, gift_cards, audit_log (step 2 follows)';
end
$dry$;
rollback;
