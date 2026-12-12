-- Platform console, still-open brief of 29 Nov (migration 151), Part 3.2: deleting a closed salon's data. Only a closed
-- salon, with a reason and its code typed; its owner is emailed (a test salon's is not); "Keep data" or reopening stops
-- it; 30 days later the scheduled job deletes everything of the salon in one step, its staff logins can never sign
-- in, and only Saloqo's own money records (by the salon's code) and one line in Changes (code and date) stay. The
-- console's payment totals do not move. Made-up names; everything is undone at the end.
begin;
create extension if not exists pgtap with schema extensions;
select plan(35);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000001120' || x)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated',
       'authenticated', case when x = 'c0' then 'noor@palm112.staff.internal' else 'purge-' || x || '@test.local' end,
       crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}',
       jsonb_build_object('display_name', case x when 'b1' then 'Layla Palm' when 'b2' then 'Omar Cedar' when 'c0' then 'Noor Cashier' else 'Platform' end)
from unnest(array['a0', 'b1', 'b2', 'c0']) x;
create function pg_temp.u(p text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000001120' || p)::uuid $$;
create function pg_temp.as_user(p text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', pg_temp.u(p), 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function pg_temp.as_admin() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end $$;
create function pg_temp.new_salon(p_user text, p_name text) returns uuid language plpgsql as $$
declare
  v uuid;
begin
  perform pg_temp.as_user(p_user);
  v := (create_business(json_build_object('business_name', p_name, 'owner_name', 'Owner', 'mode', 'gents',
        'country_code', 'AE', 'currency', 'AED', 'timezone', 'Asia/Dubai')::jsonb) ->> 'business_id')::uuid;
  perform pg_temp.as_admin();
  return v;
end $$;
create function pg_temp.palm() returns uuid language sql as $$ select current_setting('t.palm')::uuid $$;
-- The console's payment totals, as Overview shows them.
create function pg_temp.income() returns text language plpgsql as $$
declare
  v text;
begin
  perform pg_temp.as_user('a0');
  v := (admin_overview() -> 'plan_income')::text || (admin_overview() -> 'plan_income_month')::text;
  perform pg_temp.as_admin();
  return v;
end $$;
create function pg_temp.due() returns void language sql as $$
  update salon_deletions set delete_after = now() - interval '1 minute'
  where ended_at is null and code in (current_setting('t.code'), current_setting('t.cedar_code'))
$$;

delete from platform_admins;
insert into platform_admins (user_id) values (pg_temp.u('a0'));
select set_config('t.palm', pg_temp.new_salon('b1', 'Palm Salon')::text, false);
select set_config('t.cedar', pg_temp.new_salon('b2', 'Cedar Cuts')::text, false);
select set_config('t.code', (select code from businesses where id = pg_temp.palm()), false);
select set_config('t.cedar_code', (select code from businesses where id = current_setting('t.cedar')::uuid), false);
insert into test_salons (business_id, test) values (current_setting('t.cedar')::uuid, true);
-- Palm Salon: a customer, a sale, a cashier with a login; and a plan payment to Saloqo. Cedar Cuts (a test salon): a
-- payment that is not counted.
select pg_temp.as_user('b1');
insert into customers (business_id, name, phone) values (pg_temp.palm(), 'Rania Haddad', '+971501234567');
select create_sale(jsonb_build_object('branch_id', (select id from branches where business_id = pg_temp.palm()),
  'lines', jsonb_build_array(jsonb_build_object('kind', 'custom', 'name', 'Fade', 'unit_price_minor', 8000)),
  'payments', jsonb_build_array(jsonb_build_object('method', 'cash', 'amount_minor', 8000))));
select pg_temp.as_admin();
-- Its gift card (used once) and a full tax invoice for that sale (global tax brief, Part B).
select set_config('t.palm_br', (select id::text from branches where business_id = pg_temp.palm()), false);
insert into gift_cards (business_id, branch_id, code, initial_minor, balance_minor, sale_id)
select business_id, branch_id, 'PALM-0002', 5000, 3000, id from sales where business_id = pg_temp.palm();
insert into gift_card_uses (gift_card_id, business_id, sale_id, amount_minor)
select g.id, g.business_id, g.sale_id, -2000 from gift_cards g where g.business_id = pg_temp.palm();
insert into tax_invoices (sale_id, business_id, branch_id, version, customer_name, customer_tax_id, snapshot)
select id, business_id, branch_id, 1, 'Rania Haddad', '100234567800003', '{"kind": "full_invoice", "buyer": {"name": "Rania Haddad"}}'
from sales where business_id = pg_temp.palm();
select is((select count(*)::int from gift_cards where business_id = pg_temp.palm()) || '/' || (select count(*)::int from gift_card_uses where business_id = pg_temp.palm())
          || '/' || (select count(*)::int from tax_invoices where business_id = pg_temp.palm())
          || '/' || (select count(*)::int from receipt_counters where branch_id = current_setting('t.palm_br')::uuid),
  '1/1/1/1', 'Palm Salon has a gift card, its use, a full tax invoice and a receipt counter');
insert into members (business_id, user_id, role, display_name, username)
values (pg_temp.palm(), pg_temp.u('c0'), 'cashier', 'Noor Cashier', 'noor');
insert into plan_events (business_id, kind, months, amount_minor, currency, paid_until, note) values
  (pg_temp.palm(), 'activate', 6, 59400, 'AED', current_date - 1, 'Bank transfer'),
  (current_setting('t.cedar')::uuid, 'activate', 1, 9900, 'AED', current_date - 1, 'Bank transfer');
select set_config('t.income', pg_temp.income(), false);
-- A payment marked earlier: Changes named the salon.
insert into platform_audit (actor, action, business_id, subject, before, after)
values (pg_temp.u('a0'), 'payment:mark', pg_temp.palm(), 'Palm Salon', null, '{"reason": "Palm Salon paid by mistake", "mark": "void"}');

-- 1. Only platform owners, only a closed salon, a reason and the code typed.
select pg_temp.as_user('b1');
select throws_ok(format($$ select admin_delete_salon_data('%s', 'Close my account', '%s') $$, pg_temp.palm(), current_setting('t.code')),
  '42501', 'not_allowed', 'a salon owner cannot ask');
select pg_temp.as_user('a0');
select throws_ok(format($$ select admin_delete_salon_data('%s', 'The owner asked', '%s') $$, pg_temp.palm(), current_setting('t.code')),
  '22023', 'invalid_status', 'not while the salon is open');
select admin_close_salon(pg_temp.palm(), 'The owner left');
select throws_ok(format($$ select admin_delete_salon_data('%s', 'The owner asked', 'palm') $$, pg_temp.palm()),
  '22023', 'confirm_required', 'its code, typed');
select throws_ok(format($$ select admin_delete_salon_data('%s', 'x', '%s') $$, pg_temp.palm(), current_setting('t.code')),
  '22023', 'reason_required', 'and a reason');

-- 2. Asked: deleted in 30 days; the owner is told in their language; in Changes.
select is(admin_delete_salon_data(pg_temp.palm(), 'The owner asked by email', upper(current_setting('t.code'))),
  jsonb_build_object('delete_on', ((now() + interval '30 days') at time zone 'Asia/Dubai')::date, 'emailed', 1), 'in 30 days; one owner emailed');
select pg_temp.as_admin();
select is((select kind || ' ' || (data ->> 'delete_on') from owner_emails where business_id = pg_temp.palm() and kind = 'salon_delete'),
  'salon_delete ' || ((now() + interval '30 days') at time zone 'Asia/Dubai')::date, 'the warning email, with the date');
select is((select subject || ' · ' || (after ->> 'reason') from platform_audit where action = 'salon:delete_data' and business_id = pg_temp.palm()),
  current_setting('t.code') || ' · The owner asked by email', 'written in Changes');
select pg_temp.as_user('a0');
select throws_ok(format($$ select admin_delete_salon_data('%s', 'Again', '%s') $$, pg_temp.palm(), current_setting('t.code')),
  '22023', 'invalid_status', 'not twice');
select is(admin_salon_deletion(pg_temp.palm()) ->> 'delete_on', (((now() + interval '30 days') at time zone 'Asia/Dubai')::date)::text,
  'the salon''s sheet shows the date');

-- 3. Keep data; reopening stops it too.
select admin_keep_salon_data(pg_temp.palm(), 'The owner changed their mind');
select is(admin_salon_deletion(pg_temp.palm()), null, 'kept: nothing waiting');
select pg_temp.as_admin();
select is((select after ->> 'reason' from platform_audit where action = 'salon:keep_data' and business_id = pg_temp.palm() and after ? 'reason'),
  'The owner changed their mind', 'in Changes');
select pg_temp.as_user('a0');
select admin_delete_salon_data(pg_temp.palm(), 'Asked again', current_setting('t.code'));
select admin_reopen_salon(pg_temp.palm(), 'Came back');
select pg_temp.as_admin();
select is((select string_agg(outcome, ', ' order by created_at) from salon_deletions where code = current_setting('t.code')), 'kept, reopened',
  'reopening the salon stops it');

-- 4. Closed again and asked again; not done before the date.
select pg_temp.as_user('a0');
select admin_close_salon(pg_temp.palm(), 'Closed for good');
select admin_delete_salon_data(pg_temp.palm(), 'The owner asked in writing', current_setting('t.code'));
select admin_close_salon(current_setting('t.cedar')::uuid, 'Our test');
select admin_delete_salon_data(current_setting('t.cedar')::uuid, 'Our test salon', current_setting('t.cedar_code'));
select pg_temp.as_admin();
select is((select count(*)::int from owner_emails where business_id = current_setting('t.cedar')::uuid), 0, 'a test salon''s owner is not emailed');
select is((select count(*)::int from claim_salon_deletions() c where c.code in (current_setting('t.code'), current_setting('t.cedar_code'))), 0,
  'nothing before the date');
select pg_temp.as_user('b1');
select throws_ok($$ select * from claim_salon_deletions() $$, '42501', null, 'the app cannot claim deletions');
select throws_ok(format($$ select purge_salon('%s') $$, gen_random_uuid()), '42501', null, 'nor delete a salon');

-- 5. Due: the scheduled job deletes both.
select pg_temp.as_admin();
select pg_temp.due();
select is((select count(*)::int from claim_salon_deletions() c where c.code in (current_setting('t.code'), current_setting('t.cedar_code'))), 2,
  'both are due');
select is((select count(*)::int from claim_salon_deletions() c where c.code in (current_setting('t.code'), current_setting('t.cedar_code'))), 0,
  'claimed once');
select set_config('t.del', (select id::text from salon_deletions where code = current_setting('t.code') and ended_at is null), false);
select is(purge_salon(current_setting('t.del')::uuid) ->> 'deleted', 'true', 'Palm Salon deleted');
select purge_salon((select id from salon_deletions where ended_at is null and code = current_setting('t.cedar_code')));

select is((select count(*)::int from businesses where id = pg_temp.palm()), 0, 'the salon is gone');
select is((select count(*)::int from customers where business_id = pg_temp.palm()) + (select count(*)::int from sales where business_id = pg_temp.palm())
          + (select count(*)::int from members where business_id = pg_temp.palm()) + (select count(*)::int from audit_log where business_id = pg_temp.palm())
          + (select count(*)::int from journal_entries where business_id = pg_temp.palm()) + (select count(*)::int from subscriptions where business_id = pg_temp.palm())
          + (select count(*)::int from gift_cards where business_id = pg_temp.palm()) + (select count(*)::int from gift_card_uses where business_id = pg_temp.palm())
          + (select count(*)::int from tax_invoices where business_id = pg_temp.palm())
          + (select count(*)::int from receipt_counters where branch_id = current_setting('t.palm_br')::uuid),
  0, 'with its customers, sales, logins, history, books, gift cards, tax invoices and receipt numbers');
select is((select email || ' · ' || (banned_until = 'infinity') || ' · ' || raw_user_meta_data::text from auth.users where id = pg_temp.u('c0')),
  'erased-' || pg_temp.u('c0') || '@erased.staff.internal · true · {}', 'its staff login can never sign in, and has no name');
select is((select email from auth.users where id = pg_temp.u('b1')), 'purge-b1@test.local', 'the owner''s own account stays');
select is((select count(*)::int from plan_events where deleted_salon = current_setting('t.code') and business_id is null), 2,
  'Saloqo''s records of its plan stay, by its code');
select is(pg_temp.income(), current_setting('t.income'), 'the console''s payment totals do not move (a test salon''s still left out)');
select pg_temp.as_user('a0');
select is((select salon || ' · ' || code || ' · ' || amount_minor from admin_payments() where code = current_setting('t.code')),
  'Deleted salon ' || current_setting('t.code') || ' · ' || current_setting('t.code') || ' · 59400', 'the payment is listed as a deleted salon''s');
select is((select salon from admin_plan_events(1000) where kind = 'activate' and amount_minor = 59400 and business_id is null),
  'Deleted salon ' || current_setting('t.code'), 'and in the plan history');
select ok(exists (select 1 from admin_activity(null, 1000, 'salon') where summary = 'Salon data deleted: ' || current_setting('t.code')),
  'Activity says the data was deleted');
select pg_temp.as_admin();
select is((select coalesce(business_id::text, '-') || ' · ' || coalesce(reason, '-') || ' · ' || outcome from salon_deletions where id = current_setting('t.del')::uuid),
  '- · - · deleted', 'the request keeps only the code and the dates');
select is((select subject || ' · ' || coalesce(business_id::text, '-') || ' · ' || (select string_agg(k, ',' order by k) from jsonb_object_keys(after) k)
           from platform_audit where action = 'salon:data_deleted' and subject = current_setting('t.code')),
  current_setting('t.code') || ' · - · deleted_on,source', 'one line in Changes: the code and the date');
select is((select count(*)::int from platform_audit where action = 'salon:data_deleted'
                                   and subject in (current_setting('t.code'), current_setting('t.cedar_code'))), 2, 'one each');
select ok(not exists (select 1 from platform_audit where action = 'salon:data_deleted' and created_at >= now() and after::text ~ '(Palm|Layla|Rania)'), 'no names');
select is((select subject || ' · ' || (after ->> 'reason') from platform_audit where action = 'payment:mark' and actor = pg_temp.u('a0')),
  current_setting('t.code') || ' · ' || current_setting('t.code') || ' paid by mistake', 'earlier lines in Changes give its code, not its name');

-- 6. A purge that is no longer open does nothing.
select throws_ok(format($$ select purge_salon('%s') $$, current_setting('t.del')), 'P0002', 'not_found', 'once only');

select * from finish();
rollback;
