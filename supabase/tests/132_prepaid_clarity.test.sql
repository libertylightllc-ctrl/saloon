-- Prepaid clarity (owner, 23 Dec 2026; migrations 20261224000187–189). A UAE salon, VAT 5% included in prices; a
-- haircut AED 50.
-- 1. Package terms: saved, kept by each one sold, on the receipt, the customer's page and the card.
-- 2. A visit is a sale with a service done; every purchase keeps points alive; merging.
-- 3. Gift cards: names, message, last day, what is left, the buyer's balance, the page, a new code, extending.
-- 4. The card's link on receipts, and the branch's switch.
-- 5. The card: every package and membership.
-- 6. The report: who sees what, and its totals against the books.
-- 7. The one-time correction of past visits.
begin;
create extension if not exists pgtap with schema extensions;
select set_config('salon.plan_check', 'off', false);
select no_plan();
grant execute on function public.branch_today(uuid) to authenticated;

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000001320' || n)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated',
       'authenticated', 'clarity-' || n || '@test.local', crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}', '{}'
from unnest(array['a0', 'b1', 'b2', 'b3', 'b5', 'c0']) n;
create function pg_temp.as_user(p text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', ('00000000-0000-0000-0000-0000001320' || p)::uuid,
    'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function pg_temp.as_admin() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end $$;
create function pg_temp.as_anon() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform set_config('role', 'anon', true);
end $$;

select pg_temp.as_user('a0');
select set_config('t.b', (create_business('{"business_name":"Clarity Salon","owner_name":"Owner","mode":"gents",
  "vat_mode":"on","trn":"100000000000003"}') ->> 'business_id'), false);
select set_config('t.br', (select id::text from branches where business_id = current_setting('t.b')::uuid), false);
select pg_temp.as_user('c0');
select set_config('t.b2', (create_business('{"business_name":"Elsewhere","owner_name":"Other","mode":"gents"}')
  ->> 'business_id'), false);
select pg_temp.as_admin();
update branches set tax_inclusive = true where business_id = current_setting('t.b')::uuid;
create function pg_temp.member(p_user text, p_role text, p_name text) returns void language plpgsql as $$
declare v uuid;
begin
  insert into members (business_id, user_id, role, display_name, username)
  values (current_setting('t.b')::uuid, ('00000000-0000-0000-0000-0000001320' || p_user)::uuid, p_role::member_role,
          p_name, lower(p_name) || 'clarity') returning id into v;
  insert into member_branches (member_id, branch_id) values (v, current_setting('t.br')::uuid);
  if p_role <> 'accountant' then
    insert into employees (business_id, branch_id, member_id, full_name, role_title)
    values (current_setting('t.b')::uuid, current_setting('t.br')::uuid, v, p_name,
            case p_role when 'cashier' then 'cashier' when 'manager' then 'manager' else 'staff' end);
  end if;
end $$;
select pg_temp.member('b1', 'manager', 'Mona'), pg_temp.member('b2', 'cashier', 'Dina'), pg_temp.member('b3', 'staff', 'Sami'),
       pg_temp.member('b5', 'accountant', 'Amal');
with x as (insert into services (business_id, category_id, name, price_minor, duration_min, tax_category)
  values (current_setting('t.b')::uuid,
          (select id from service_categories where business_id = current_setting('t.b')::uuid order by id limit 1),
          'Haircut CL', 5000, 30, 'hair_service') returning id)
select set_config('t.hc', id::text, false) from x;
create function pg_temp.customer(p_key text, p_name text, p_phone text) returns void language plpgsql as $$
declare v uuid;
begin
  insert into customers (business_id, name, phone) values (current_setting('t.b')::uuid, p_name, p_phone) returning id into v;
  perform set_config('t.' || p_key, v::text, false);
end $$;
select pg_temp.customer('cr', 'Rania', '+971501320001'), pg_temp.customer('co', 'Omar', '+971501320002'),
       pg_temp.customer('cl', 'Layla', '+971501320003'), pg_temp.customer('cd', 'Rania Again', '+971501320004'),
       pg_temp.customer('cn', 'Nadia', '+971501320005');
create function pg_temp.today() returns date language sql as $$ select branch_today(current_setting('t.br')::uuid) $$;
-- A sale: who rings it up, for whom ('' nobody), its lines, what is paid in cash.
create function pg_temp.sale(p_user text, p_customer text, p_lines jsonb, p_cash bigint, p_more jsonb default '{}')
returns jsonb language plpgsql as $$
begin
  perform pg_temp.as_user(p_user);
  return create_sale(jsonb_build_object('branch_id', current_setting('t.br'), 'lines', p_lines,
    'payments', case when p_cash > 0 then jsonb_build_array(jsonb_build_object('method', 'cash', 'amount_minor', p_cash))
                     else '[]'::jsonb end)
    || case when p_customer = '' then '{}'::jsonb
            else jsonb_build_object('customer_id', current_setting('t.' || p_customer)) end || p_more);
end $$;
create function pg_temp.cut() returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object('kind', 'service', 'service_id', current_setting('t.hc')))
$$;
create function pg_temp.visits(p_customer text) returns text language sql security definer as $$
  select visit_count || case when last_visit_at is null then ' never' else ' seen' end
         || case when last_purchase_at is null then ' never' else ' bought' end
  from customers where id = current_setting('t.' || p_customer)::uuid
$$;
create function pg_temp.snap(p_sale text) returns jsonb language sql security definer as $$
  select tax_snapshot from sales where id = (current_setting(p_sale)::jsonb ->> 'sale_id')::uuid
$$;
create function pg_temp.receipt(p_sale text) returns jsonb language sql security definer as $$
  select public_receipt(receipt_token) -> 'sale' from sales where id = (current_setting(p_sale)::jsonb ->> 'sale_id')::uuid
$$;

-- 1. Package terms ------------------------------------------------------------------------------------------------
select pg_temp.as_user('a0');
create function pg_temp.pack(p_terms text, p_id text default null) returns text language sql as $$
  select save_package(jsonb_strip_nulls(jsonb_build_object('id', p_id, 'business_id', current_setting('t.b'), 'name', 'Ten Cuts',
    'price_minor', 40000, 'valid_months', 3, 'shareable', true, 'all_branches', true, 'terms', p_terms,
    'items', jsonb_build_array(jsonb_build_object('service_id', current_setting('t.hc'), 'sessions', 10)))))::text
$$;
select set_config('t.p', pg_temp.pack('  Not refundable after 7 days.  '), false);
select is((select terms from packages where id = current_setting('t.p')::uuid), 'Not refundable after 7 days.',
  'a package has terms');
select throws_ok($$ select pg_temp.pack(repeat('x', 201)) $$, '22023', 'invalid_rules', 'up to 200 letters');
select set_config('t.s1', pg_temp.sale('a0', 'cr', jsonb_build_array(jsonb_build_object('kind', 'package',
  'package_id', current_setting('t.p'))), 40000)::text, false);
select pg_temp.as_user('a0');
select pg_temp.pack(null, current_setting('t.p'));
select is((select terms from packages where id = current_setting('t.p')::uuid), null, 'the owner can take them off');
select is((select terms from customer_packages where customer_id = current_setting('t.cr')::uuid),
  'Not refundable after 7 days.', 'the one Rania bought keeps the terms it was sold with');
select is(pg_temp.receipt('t.s1') #>> '{sale_lines,0,package_terms}', 'Not refundable after 7 days.', 'on the shared receipt');
select is(pg_temp.snap('t.s1') #>> '{benefits,packages,0,terms}', 'Not refundable after 7 days.', 'and in its saved copy');
select is(customer_balances(current_setting('t.br')::uuid, current_setting('t.cr')::uuid) #>> '{packages,0,terms}',
  'Not refundable after 7 days.', 'and on the customer''s page');

-- 2. Visits -------------------------------------------------------------------------------------------------------
select is(pg_temp.visits('cr'), '0 never bought', 'buying a package is not a visit');
select pg_temp.as_admin();
select set_config('t.i', (select i.id::text from customer_package_items i join customer_packages k on k.id = i.customer_package_id
                          where k.customer_id = current_setting('t.cr')::uuid), false);
select set_config('t.s2', pg_temp.sale('b2', 'cr', jsonb_build_array(jsonb_build_object('kind', 'package_use',
  'customer_package_item_id', current_setting('t.i'))), 0)::text, false);
select is(pg_temp.visits('cr'), '1 seen bought', 'a session used is');
select pg_temp.sale('b2', 'co', '[{"kind":"gift_card","unit_price_minor":5000}]', 5000);
select is(pg_temp.visits('co'), '0 never bought', 'a gift card bought is not');
select pg_temp.sale('b2', 'co', pg_temp.cut(), 5000);
select is(pg_temp.visits('co'), '1 seen bought', 'a haircut is');
select pg_temp.sale('b2', 'co', '[{"kind":"custom","name":"Shampoo","unit_price_minor":3000,"tax_category":"product"}]', 3000);
select is(pg_temp.visits('co'), '1 seen bought', 'a typed product is not');
select pg_temp.sale('b2', 'co', '[{"kind":"custom","name":"Head Massage","unit_price_minor":3000,"tax_category":"other_service"}]', 3000);
select is(pg_temp.visits('co'), '2 seen bought', 'a typed service is');
select pg_temp.as_user('a0');
select is((select visits || ' ' || month_visits from report_customers(current_setting('t.b')::uuid, to_char(pg_temp.today(), 'YYYY-MM'))
           where customer_id = current_setting('t.co')::uuid), '2 2', 'the customer report counts the same visits');
-- Points stay alive with any purchase.
select save_loyalty(jsonb_build_object('business_id', current_setting('t.b'), 'stamps_on', false,
  'points_on', true, 'points_per_unit', 1, 'points_reward_points', 100, 'points_reward_minor', 1000, 'points_min', 100,
  'all_branches', true));
select set_config('t.s3', pg_temp.sale('b2', 'cn', pg_temp.cut() || pg_temp.cut() || pg_temp.cut(), 15000)::text, false);
select is(pg_temp.snap('t.s3') #>> '{benefits,points}',
  '{"min": 100, "have": 150, "used": 0, "earned": 150, "used_minor": 0, "reward_minor": 1000, "reward_points": 100}',
  'the receipt keeps what points are worth: 100 for AED 10');
select pg_temp.as_admin();
update customers set last_visit_at = now() - interval '14 months', last_purchase_at = now() - interval '1 month'
where id = current_setting('t.cn')::uuid;
select is((select points from loyalty_balance(current_setting('t.cn')::uuid, pg_temp.today())), 150,
  'no visit for 14 months, but a purchase last month: her points stay');
update customers set last_purchase_at = now() - interval '13 months' where id = current_setting('t.cn')::uuid;
select is((select points from loyalty_balance(current_setting('t.cn')::uuid, pg_temp.today())), 0,
  'nothing bought for 13 months: they end');
update customers set last_purchase_at = now() where id = current_setting('t.cn')::uuid;

-- 3. Gift cards --------------------------------------------------------------------------------------------------
create function pg_temp.gift(p_from text, p_to text, p_message text, p_amount bigint default 20000) returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object('kind', 'gift_card', 'unit_price_minor', p_amount,
    'gift', jsonb_build_object('from', p_from, 'to', p_to, 'message', p_message)))
$$;
select set_config('t.g1', pg_temp.sale('b2', 'cl', pg_temp.cut() || pg_temp.gift('Layla', ' Huda ', 'Happy Birthday!'), 25000)::text, false);
select ok((current_setting('t.g1')::jsonb #>> '{gift_cards,0,token}') ~ '^[A-Za-z0-9_-]{24}$', 'a gift card sold gets its own link');
select is(pg_temp.snap('t.g1') #> '{gift_cards_sold,0}' ? 'token', false, 'the link is not kept in the receipt''s saved copy');
select pg_temp.as_admin();
select is((select from_name || '|' || recipient_name || '|' || message || '|' || coalesce(expires_on::text, 'never') from gift_cards
           where code = current_setting('t.g1')::jsonb #>> '{gift_cards,0,code}'), 'Layla|Huda|Happy Birthday!|never',
  'from, to, the message; no end unless the owner turned it on');
select is(customer_gift_balance(current_setting('t.cl')::uuid), 0::bigint, 'a card for Huda is not Layla''s balance');
select is(customer_gift_balance(current_setting('t.co')::uuid), 5000::bigint, 'one with nobody''s name on it is the buyer''s');
select pg_temp.as_user('b2');
select is((customer_balances(current_setting('t.br')::uuid, current_setting('t.cl')::uuid) #>> '{gifts_bought,0,to}') || ' ' ||
          (customer_balances(current_setting('t.br')::uuid, current_setting('t.cl')::uuid) #>> '{gifts_bought,0,left_minor}'),
  'Huda 20000', 'Layla''s page lists it under gift cards bought');
select set_config('t.tok', current_setting('t.g1')::jsonb #>> '{gift_cards,0,token}', false);
select pg_temp.as_anon();
select is((select (c #>> '{salon,name}') || ' ' || (c ->> 'state') || ' ' || (c ->> 'left_minor') || ' ' || (c ->> 'from') || ' '
                  || (c ->> 'to') || ' ' || (c ->> 'message') || ' ' || (c ->> 'code' = current_setting('t.g1')::jsonb #>> '{gift_cards,0,code}')
                  || ' ' || (c ? 'expires_on')
           from public_gift_card(current_setting('t.tok')) c),
  'Clarity Salon active 20000 Layla Huda Happy Birthday! true false', 'its page, without signing in');
select is(public_gift_card('AAAAAAAAAAAAAAAAAAAAAAAA'), null, 'an unknown link shows nothing');
select is(public_gift_card('short'), null, 'nor a malformed one');
-- Used in part: what is left, on the receipt and the page.
select set_config('t.s4', pg_temp.sale('b2', '', pg_temp.cut(), 0, jsonb_build_object('gift_card',
  jsonb_build_object('code', current_setting('t.g1')::jsonb #>> '{gift_cards,0,code}', 'amount_minor', 5000)))::text, false);
select is(pg_temp.snap('t.s4') ->> 'gift_card_left', '15000', 'the receipt says AED 150 is left on the gift card');
select is(public_gift_card(current_setting('t.tok')) ->> 'left_minor', '15000', 'and so does its page');
select is(pg_temp.snap('t.s3') ? 'gift_card_left', false, 'a sale without a gift card says nothing about one');
-- Expiry: owner only, for cards sold after.
select pg_temp.as_user('b1');
select throws_ok(format('select set_gift_card_months(%L, 12)', current_setting('t.b')), '42501', 'not_allowed',
  'a manager cannot turn expiry on');
select pg_temp.as_user('a0');
select throws_ok(format('select set_gift_card_months(%L, 0)', current_setting('t.b')), '22023', 'invalid_setting', 'one month or more');
select set_gift_card_months(current_setting('t.b')::uuid, 12);
select set_config('t.g2', pg_temp.sale('b2', 'cl', pg_temp.gift('', '', ''), 20000)::text, false);
select pg_temp.as_admin();
select is((select (expires_on = package_valid_until(pg_temp.today(), 12)) || ' ' || coalesce(recipient_name, 'nobody') from gift_cards
           where code = current_setting('t.g2')::jsonb #>> '{gift_cards,0,code}'), 'true nobody', 'the next one lasts 12 months');
select is((select expires_on from gift_cards where token = current_setting('t.tok')), null::date, 'the one already sold never ends');
select set_config('t.gid', (select id::text from gift_cards where code = current_setting('t.g2')::jsonb #>> '{gift_cards,0,code}'), false);
update gift_cards set expires_on = pg_temp.today() - 1 where id = current_setting('t.gid')::uuid;
create function pg_temp.pay2() returns jsonb language sql as $$
  select pg_temp.sale('b2', '', pg_temp.cut(), 0, jsonb_build_object('gift_card',
    jsonb_build_object('code', current_setting('t.g2')::jsonb #>> '{gift_cards,0,code}', 'amount_minor', 5000)))
$$;
select throws_ok('select pg_temp.pay2()', '22023', 'gift_card_expired', 'past its last day it can''t be used');
select pg_temp.as_user('b2');
select is(gift_card_balance(current_setting('t.br')::uuid, current_setting('t.g2')::jsonb #>> '{gift_cards,0,code}') ->> 'expired',
  'true', 'checking its balance says so');
select is(public_gift_card(current_setting('t.g2')::jsonb #>> '{gift_cards,0,token}') ->> 'state', 'expired', 'and its page');
select pg_temp.as_admin();
select is(customer_gift_balance(current_setting('t.cl')::uuid), 0::bigint, 'it is not in Layla''s balance');
select pg_temp.as_user('b1');
select throws_ok(format('select gift_card_extend(%L, %L, %L)', current_setting('t.gid'), pg_temp.today() + 30, 'She was away'),
  '42501', 'not_allowed', 'only the owner extends one');
select pg_temp.as_user('a0');
select throws_ok(format('select gift_card_extend(%L, %L, %L)', current_setting('t.gid'), pg_temp.today() + 30, ''),
  '22023', 'reason_required', 'with a reason');
select throws_ok(format('select gift_card_extend(%L, %L, %L)', current_setting('t.gid'), pg_temp.today() - 1, 'She was away'),
  '22023', 'invalid_date', 'to a later day');
select gift_card_extend(current_setting('t.gid')::uuid, pg_temp.today(), 'She was away');
select lives_ok('select pg_temp.pay2()', 'on its last day it still works');
select pg_temp.as_user('a0');
select gift_card_extend(current_setting('t.gid')::uuid, null, 'No end for her');
select pg_temp.as_admin();
select is((select coalesce(expires_on::text, 'never') || ' ' || balance_minor from gift_cards where id = current_setting('t.gid')::uuid),
  'never 15000', 'or with no end; the money on it never changed');
-- A new code and link.
select set_config('t.gid1', (select id::text from gift_cards where token = current_setting('t.tok')), false);
select pg_temp.as_user('b2');
select throws_ok(format('select gift_card_new_code(%L, %L)', current_setting('t.gid1'), 'Sent to a stranger'), '42501', 'not_allowed',
  'the front desk cannot give a new code');
select pg_temp.as_user('c0');
select throws_ok(format('select gift_card_new_code(%L, %L)', current_setting('t.gid1'), 'Not my salon'), '42501', 'not_allowed',
  'nor another salon''s owner');
select pg_temp.as_user('b1');
select set_config('t.new', gift_card_new_code(current_setting('t.gid1')::uuid, 'Sent to a stranger')::text, false);
select isnt(current_setting('t.new')::jsonb ->> 'code', current_setting('t.g1')::jsonb #>> '{gift_cards,0,code}', 'a manager can');
select is((public_gift_card(current_setting('t.tok')) ->> 'gone') || ' ' ||
          (public_gift_card(current_setting('t.new')::jsonb ->> 'token') ->> 'left_minor'), 'true 15000',
  'the old link stops, the new one shows the money');
select throws_ok(format('select gift_card_balance(%L, %L)', current_setting('t.br'), current_setting('t.g1')::jsonb #>> '{gift_cards,0,code}'),
  'P0002', 'gift_card_not_found', 'and so does the old code');
select is(pg_temp.receipt('t.g1') #> '{links,gift_cards}', '[]', 'the old receipt does not lead to the new code');
select throws_ok('select count(*) from gift_card_links', '42501', null, 'nobody reads the old codes');
select pg_temp.as_admin();
select is((select count(*)::int from audit_log where business_id = current_setting('t.b')::uuid and entity_type = 'gift_card'
             and summary like '%' || (current_setting('t.new')::jsonb ->> 'code') || '%'), 0, 'the activity log never holds a full code');
select is((select count(*)::int from audit_log where business_id = current_setting('t.b')::uuid
             and (summary like 'Gave a gift card a new code, now ending ____: Sent to a stranger'
                  or summary like 'Extended the gift card ending ____ to % She was away'
                  or summary like 'Removed the end date of the gift card ending ____: No end for her'
                  or summary = 'New gift cards last 12 months')), 4, 'each change is in the activity log');

-- 4. The card's link on receipts ---------------------------------------------------------------------------------
select pg_temp.as_admin();
select is(pg_temp.receipt('t.s2') #>> '{links,card}', (select token from customer_cards where customer_id = current_setting('t.cr')::uuid
  and replaced_at is null), 'Rania''s receipt carries her card''s link');
select is(pg_temp.receipt('t.s4') -> 'links' ? 'card' and (pg_temp.receipt('t.s4') #>> '{links,card}') is not null, false,
  'a receipt with no customer does not');
select pg_temp.as_user('b2');
select is(receipt_links((current_setting('t.g2')::jsonb ->> 'sale_id')::uuid) #>> '{gift_cards,0,token}',
  current_setting('t.g2')::jsonb #>> '{gift_cards,0,token}', 'the printed receipt gets the gift card''s link');
select pg_temp.as_user('b3');
select throws_ok(format('select receipt_links(%L)', current_setting('t.s2')::jsonb ->> 'sale_id'), '42501', 'not_allowed',
  'a stylist: not for another''s sale');
select pg_temp.as_user('b5');
select throws_ok(format('select receipt_links(%L)', current_setting('t.s2')::jsonb ->> 'sale_id'), '42501', 'not_allowed',
  'nor the accountant');
select pg_temp.as_user('a0');
select throws_ok(format($$ select update_branch(%L, '{"settings":{"card_on_receipts":"no"}}') $$, current_setting('t.br')),
  '22023', 'unknown_setting: card_on_receipts', 'the switch is on or off');
select update_branch(current_setting('t.br')::uuid, '{"settings":{"card_on_receipts":false}}');
select is(pg_temp.receipt('t.s2') #>> '{links,card}', null, 'turned off: no card link on receipts');
select update_branch(current_setting('t.br')::uuid, '{"settings":{"card_on_receipts":true}}');

-- 5. The card ----------------------------------------------------------------------------------------------------
select pg_temp.as_admin();
create function pg_temp.card(p_customer text) returns jsonb language sql security definer as $$
  select public_card(token) from customer_cards where customer_id = current_setting('t.' || p_customer)::uuid and replaced_at is null
$$;
select is((select (c ->> 'kind') || ' ' || (c #>> '{packages,0,name}') || ' ' || (c #>> '{packages,0,items,0,left}') || '/'
                  || (c #>> '{packages,0,items,0,sessions}') || ' ' || (c #>> '{packages,0,shared}') || ' ' || (c #>> '{packages,0,terms}')
           from pg_temp.card('cr') c), 'loyalty Ten Cuts 9/10 false Not refundable after 7 days.', 'the card shows the package');
update loyalty_settings set points_on = false where business_id = current_setting('t.b')::uuid;
select is(pg_temp.card('cr') ->> 'kind', 'package', 'with only a package it is a Package Card');
select is(customer_has_prepaid(current_setting('t.cl')::uuid, pg_temp.today()), false, 'nothing held, no loyalty: no card on receipts');
insert into customer_package_users (customer_package_id, customer_id)
select id, current_setting('t.cl')::uuid from customer_packages where customer_id = current_setting('t.cr')::uuid;
select is(customer_has_prepaid(current_setting('t.cl')::uuid, pg_temp.today()), true, 'shared with Layla: she has one');
select set_config('t.s5', pg_temp.sale('b2', 'cl', pg_temp.cut(), 5000)::text, false);
select is(pg_temp.card('cl') #>> '{packages,0,shared}', 'true', 'marked as shared on hers');
select pg_temp.as_user('a0');
select set_config('t.m1', save_membership(jsonb_build_object('business_id', current_setting('t.b'), 'name', 'Four Cuts',
  'monthly_price_minor', 15000, 'benefit', 'visits', 'visits_per_month', 4,
  'service_ids', jsonb_build_array(current_setting('t.hc'))))::text, false);
select set_config('t.m2', save_membership(jsonb_build_object('business_id', current_setting('t.b'), 'name', 'Twenty Off',
  'monthly_price_minor', 10000, 'benefit', 'percent_off', 'percent_bps', 2000, 'all_services', true))::text, false);
select set_config('t.s6', pg_temp.sale('b2', 'cr', jsonb_build_array(
  jsonb_build_object('kind', 'membership', 'membership_id', current_setting('t.m1')),
  jsonb_build_object('kind', 'membership', 'membership_id', current_setting('t.m2'))), 25000)::text, false);
select is(jsonb_array_length(pg_temp.card('cr') -> 'memberships'), 2, 'two memberships: the card shows both');
select is((pg_temp.card('cr') -> 'membership') = (pg_temp.card('cr') #> '{memberships,0}'), true, 'the first also where it was before');
select is(pg_temp.snap('t.s6') #>> '{benefits,memberships,0,price_minor}', '15000', 'the receipt keeps the next payment''s amount');
select is(pg_temp.visits('cr'), '1 seen bought', 'paying for a membership is not a visit');

-- 6. The report --------------------------------------------------------------------------------------------------
select pg_temp.as_admin();
update loyalty_settings set points_on = true where business_id = current_setting('t.b')::uuid;
select pg_temp.as_user('a0');
select set_config('t.r', prepaid_report(current_setting('t.b')::uuid)::text, false);
select is((select jsonb_array_length(r -> 'packages') || ' ' || jsonb_array_length(r -> 'memberships') || ' '
                  || jsonb_array_length(r -> 'gift_cards') || ' ' || (r #>> '{packages,0,left}') || ' ' || (r #>> '{packages,0,phone}')
           from (select current_setting('t.r')::jsonb as r) x), '1 2 3 9 +971 50 132 0001', 'the owner sees who holds what, with phones');
select is(current_setting('t.r')::jsonb #>> '{owed,packages_minor}', current_setting('t.r')::jsonb #>> '{owed,books_packages_minor}',
  'the value of sessions left is what the books hold');
select is((current_setting('t.r')::jsonb #>> '{owed,gift_cards_minor}') || ' ' || (current_setting('t.r')::jsonb #>> '{owed,books_gift_cards_minor}'),
  '35000 35000', 'and so is the money on gift cards: AED 50 + 150 + 150');
select is(current_setting('t.r')::jsonb::text like '%' || (current_setting('t.new')::jsonb ->> 'code') || '%', false, 'no full codes');
select is((select (x ->> 'points') || ' ' || (x ->> 'value_minor') from jsonb_array_elements(current_setting('t.r')::jsonb -> 'points') x
           where x ->> 'customer' = 'Nadia'), '150 1000', 'points, and what whole rewards are worth');
select pg_temp.as_user('b1');
select is((select (r -> 'owed')::text || ' ' || (r #> '{packages,0,owed_minor}')::text || ' ' || (r #>> '{packages,0,customer}')
           from prepaid_report(current_setting('t.b')::uuid) r), 'null null Rania', 'a manager: the lists, not what is owed');
select pg_temp.as_user('b5');
select is((select (r #>> '{owed,gift_cards_minor}') || ' ' || (r #> '{packages,0,phone}')::text
           from prepaid_report(current_setting('t.b')::uuid) r), '35000 null', 'the accountant: amounts, no phone numbers');
select pg_temp.as_user('b2');
select throws_ok(format('select prepaid_report(%L)', current_setting('t.b')), '42501', 'not_allowed', 'not the front desk');
select pg_temp.as_user('c0');
select throws_ok(format('select prepaid_report(%L)', current_setting('t.b')), '42501', 'not_allowed', 'nor another salon');

-- Merging and deleting a customer.
select pg_temp.as_admin();
update customers set last_purchase_at = '2026-01-01' where id = current_setting('t.cd')::uuid;
update customers set last_purchase_at = '2025-01-01' where id = current_setting('t.co')::uuid;
select pg_temp.as_user('a0');
select merge_customers(current_setting('t.br')::uuid, current_setting('t.co')::uuid, current_setting('t.cd')::uuid);
select pg_temp.as_admin();
select is((select last_purchase_at::date from customers where id = current_setting('t.co')::uuid), '2026-01-01'::date,
  'merged: the later purchase counts');
select pg_temp.as_user('a0');
select delete_customer(current_setting('t.br')::uuid, current_setting('t.cl')::uuid, 'She asked for it');
select pg_temp.as_admin();
select is((select concat(from_name, recipient_name, message, ' ', balance_minor) from gift_cards where id = current_setting('t.gid1')::uuid),
  ' 15000', 'a deleted customer''s names and message go; the card keeps its money');

-- 7. Past visits, once -------------------------------------------------------------------------------------------
-- As counted before: every purchase a visit. The same statement as migration 189's.
update customers c set visit_count = (select count(*) from sales s where s.customer_id = c.id),
  last_visit_at = (select max(s.created_at) from sales s where s.customer_id = c.id)
where c.business_id = current_setting('t.b')::uuid;
with x as (
  select s.customer_id, count(*) filter (where not public.sale_is_visit(s.id))::int as purchases,
         max(s.created_at) filter (where public.sale_is_visit(s.id)) as last_visit,
         max(s.created_at) as last_sale
  from sales s where s.customer_id is not null group by s.customer_id)
update public.customers c set
  visit_count = greatest(c.visit_count - x.purchases, 0),
  last_visit_at = case when c.last_visit_at > x.last_sale then c.last_visit_at else x.last_visit end
from x where x.customer_id = c.id and x.purchases > 0;
select is(pg_temp.visits('cr') || ', ' || pg_temp.visits('co'), '1 seen bought, 2 seen bought',
  'the counts come out as if visits had always been counted this way');
select * from finish();
rollback;
