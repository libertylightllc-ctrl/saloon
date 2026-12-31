-- Asking for a Google review on receipts (Release 2 Part B, the owner, 16 Dec 2026; migration 20261216000162). Only
-- Google's links are kept, set by the owner per branch; saving the first link turns the line on. A sale is decided the
-- first time its receipt is printed, shared or sent, and the answer is kept: every customer at most once every 90 days,
-- a sale with no customer always, nothing while the line is off or for sales from before it was turned on, refunded
-- in full or without a frozen receipt copy. The receipt link page shows the kept link; Home's setup gains the step.
begin;
create extension if not exists pgtap with schema extensions;
select set_config('salon.plan_check', 'off', false);
select plan(50);
grant execute on function public.branch_today(uuid), public.business_today(uuid), public.unique_business_code(text),
  public.branch_setting(uuid, text, jsonb) to authenticated;

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000001180' || n)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated',
       'authenticated', 'google-review-' || n || '@test.local', crypt('pw-12345', gen_salt('bf')), now(), now(), now(),
       '{}', '{}'
from unnest(array['a0', 'b0', 'c1', 'd2', 'e1', 'e2']) n;
create function pg_temp.as_user(p text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', ('00000000-0000-0000-0000-0000001180' || p)::uuid,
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

-- The owner (a0) with branch A; another salon (b0).
select pg_temp.as_user('a0');
select set_config('t.b', (create_business('{"business_name":"Review Salon","owner_name":"Owner","mode":"gents",
  "vat_mode":"off"}') ->> 'business_id'), false);
select set_config('t.bra', (select id::text from branches where business_id = current_setting('t.b')::uuid), false);
select pg_temp.as_user('b0');
select create_business('{"business_name":"Other Salon","owner_name":"Other","mode":"gents","vat_mode":"off"}');

-- Front desk Dina (c1) and stylists Sami (e1) and Rami (e2) at A; manager Maya (d2) at branch B only.
select pg_temp.as_admin();
with b as (insert into branches (business_id, name, mode, created_at)
           values (current_setting('t.b')::uuid, 'Branch B', 'gents', clock_timestamp()) returning id)
select set_config('t.brb', id::text, false) from b;
create function pg_temp.member(p_user text, p_role text, p_name text, p_branch text default 't.bra') returns void
language plpgsql as $$
declare v uuid;
begin
  insert into members (business_id, user_id, role, display_name, username)
  values (current_setting('t.b')::uuid, ('00000000-0000-0000-0000-0000001180' || p_user)::uuid, p_role::member_role,
          p_name, lower(p_name) || 'oneeighteen') returning id into v;
  insert into member_branches (member_id, branch_id) values (v, current_setting(p_branch)::uuid);
  insert into employees (business_id, branch_id, member_id, full_name, role_title)
  values (current_setting('t.b')::uuid, current_setting(p_branch)::uuid, v, p_name,
          case p_role when 'cashier' then 'cashier' when 'manager' then 'manager' else 'staff' end)
  returning id into v;
  perform set_config('t.e' || p_user, v::text, false);
end $$;
select pg_temp.member('c1', 'cashier', 'Dina'), pg_temp.member('e1', 'staff', 'Sami'),
       pg_temp.member('e2', 'staff', 'Rami'), pg_temp.member('d2', 'manager', 'Maya', 't.brb');
with c as (insert into customers (business_id, name) values (current_setting('t.b')::uuid, 'Customer X') returning id)
select set_config('t.cx', id::text, false) from c;
with c as (insert into customers (business_id, name) values (current_setting('t.b')::uuid, 'Customer Y') returning id)
select set_config('t.cy', id::text, false) from c;

-- A sale at branch A by the owner: with a customer (or none) and the stylist named.
create function pg_temp.sell(p_ref text, p_customer text default null, p_staff text default null) returns uuid
language plpgsql as $$
begin
  perform pg_temp.as_user('a0');
  return (create_sale(jsonb_build_object('branch_id', current_setting('t.bra'), 'client_ref', p_ref,
    'customer_id', p_customer, 'employee_id', p_staff,
    'lines', '[{"kind":"custom","name":"Fade","unit_price_minor":5000}]'::jsonb,
    'payments', '[{"method":"cash","amount_minor":5000}]'::jsonb)) ->> 'sale_id')::uuid;
end $$;
create function pg_temp.ask(p_sale uuid, p_user text default 'a0') returns text language plpgsql as $$
begin
  perform pg_temp.as_user(p_user);
  return receipt_review_link(p_sale);
end $$;
create function pg_temp.kept(p_sale uuid) returns text language sql as $$
  select coalesce(review_link, case when review_checked_at is null then 'undecided' else 'no' end) from sales where id = p_sale
$$;

-- 1. Only Google's links.
select is(google_review_link('https://g.page/r/CabcDEF123/review'), 'https://g.page/r/CabcDEF123/review', 'a g.page link is kept');
select is(google_review_link('  g.page/r/CabcDEF123/review '), 'https://g.page/r/CabcDEF123/review', 'https:// is added');
select is(google_review_link('http://maps.app.goo.gl/AbCd1234'), 'https://maps.app.goo.gl/AbCd1234', 'http becomes https');
select is(google_review_link('https://search.google.com/local/writereview?placeid=ChIJabc'),
          'https://search.google.com/local/writereview?placeid=ChIJabc', 'the write-a-review link is kept');
select is(google_review_link('https://www.google.com/maps/place/Review+Salon/'), 'https://www.google.com/maps/place/Review+Salon/',
          'a Google Maps link is kept');
select is(google_review_link('https://example.com/review'), null, 'another site is not');
select is(google_review_link('https://www.google.com/search?q=salon'), null, 'nor a Google search');
select is(google_review_link('https://g.page/r/a b'), null, 'nor a link with a space');
select is(google_review_link('https://g.page/r/' || repeat('x', 300)), null, 'nor one over 300 characters');
select is(google_review_link('   '), null, 'blank is no link');

-- 2. Before a link: off, and Home's setup asks for it.
select pg_temp.as_user('a0');
select is(dashboard_today(current_setting('t.bra')::uuid) -> 'setup' ->> 'google_review', 'false', 'Home: the step is not done');
select set_config('t.s0', pg_temp.sell('gr-0')::text, false);
select is(pg_temp.ask(current_setting('t.s0')::uuid), null, 'while off, no sale is asked');
select is(pg_temp.kept(current_setting('t.s0')::uuid), 'undecided', 'and nothing is kept on the sale');
select pg_temp.as_user('a0');
select throws_ok($$ select set_branch_google_review(current_setting('t.bra')::uuid, '', true) $$, '22023', 'review_link_needed',
                 'the line cannot be on without a link');
select throws_ok($$ select set_branch_google_review(current_setting('t.bra')::uuid, 'https://example.com/x', true) $$, '22023',
                 'invalid_review_link', 'a link that is not Google''s is refused');
select pg_temp.as_user('c1');
select throws_ok($$ select set_branch_google_review(current_setting('t.bra')::uuid, 'https://g.page/r/x/review', true) $$,
                 '42501', null, 'only the owner sets it');

-- 3. The owner saves the first link: on.
select pg_temp.as_user('a0');
select is(set_branch_google_review(current_setting('t.bra')::uuid, 'g.page/r/CabcDEF123/review', true),
          '{"on": true, "url": "https://g.page/r/CabcDEF123/review"}'::jsonb, 'the first link is saved, tidied, and on');
select is(dashboard_today(current_setting('t.bra')::uuid) -> 'setup' ->> 'google_review', 'true', 'Home: the step is done');
select pg_temp.as_admin();
select ok((select google_review_on and google_review_since is not null from branches where id = current_setting('t.bra')::uuid),
          'the branch notes when it was turned on');
select is((select count(*)::int from audit_log where business_id = current_setting('t.b')::uuid
             and summary in ('Google review link saved: https://g.page/r/CabcDEF123/review',
                             'Turned on the Google review line on receipts')), 2, 'both changes are in the activity log');
select throws_ok($$ update branches set google_review_url = 'https://example.com/x' where id = current_setting('t.bra')::uuid $$,
                 '23514', null, 'the table itself keeps only Google links');
select throws_ok($$ update branches set google_review_url = null where id = current_setting('t.bra')::uuid $$,
                 '23514', null, 'and no switch without a link');

-- 4. A sale with no customer always carries it; the answer is kept.
select set_config('t.s1', pg_temp.sell('gr-1')::text, false);
select is(pg_temp.ask(current_setting('t.s1')::uuid), 'https://g.page/r/CabcDEF123/review', 'a sale with no customer is asked');
select is(pg_temp.kept(current_setting('t.s1')::uuid), 'https://g.page/r/CabcDEF123/review', 'and the link is kept on the sale');
select set_config('t.s1b', pg_temp.sell('gr-1b')::text, false);
select is(pg_temp.ask(current_setting('t.s1b')::uuid), 'https://g.page/r/CabcDEF123/review', 'so is the next one');
select pg_temp.as_admin();
update sales set created_at = now() - interval '1 minute' where id = current_setting('t.s0')::uuid;
select is(pg_temp.ask(current_setting('t.s0')::uuid), null, 'a sale from before the line was on is never asked');

-- 5. A customer at most once every 90 days, counted from the last receipt that carried it.
select set_config('t.x1', pg_temp.sell('gr-x1', current_setting('t.cx'))::text, false);
select set_config('t.x2', pg_temp.sell('gr-x2', current_setting('t.cx'))::text, false);
select is(pg_temp.ask(current_setting('t.x1')::uuid), 'https://g.page/r/CabcDEF123/review', 'customer X: the first receipt asks');
select is(pg_temp.ask(current_setting('t.x2')::uuid), null, 'the next one the same day does not');
select is(pg_temp.kept(current_setting('t.x2')::uuid), 'no', 'and that is kept too');
select pg_temp.as_admin();
update sales set review_checked_at = now() - interval '89 days' where id = current_setting('t.x1')::uuid;
select set_config('t.x3', pg_temp.sell('gr-x3', current_setting('t.cx'))::text, false);
select is(pg_temp.ask(current_setting('t.x3')::uuid), null, '89 days after the last one: not yet');
select pg_temp.as_admin();
update sales set review_checked_at = now() - interval '91 days' where id = current_setting('t.x1')::uuid;
select set_config('t.x4', pg_temp.sell('gr-x4', current_setting('t.cx'))::text, false);
select is(pg_temp.ask(current_setting('t.x4')::uuid), 'https://g.page/r/CabcDEF123/review', '91 days after: asked again');
select is(pg_temp.ask(current_setting('t.x2')::uuid), null, 'a reprint of a sale that was not asked stays the same');
select set_config('t.y1', pg_temp.sell('gr-y1', current_setting('t.cy'))::text, false);
select is(pg_temp.ask(current_setting('t.y1')::uuid), 'https://g.page/r/CabcDEF123/review', 'each customer on their own');

-- 6. A new link: sales already decided keep theirs.
select pg_temp.as_user('a0');
select is(set_branch_google_review(current_setting('t.bra')::uuid, 'https://maps.app.goo.gl/NewLink1', true) ->> 'url',
          'https://maps.app.goo.gl/NewLink1', 'the owner changes the link');
select is(pg_temp.ask(current_setting('t.s1')::uuid), 'https://g.page/r/CabcDEF123/review', 'a reprint keeps the link it had');
select set_config('t.s2', pg_temp.sell('gr-2')::text, false);
select is(pg_temp.ask(current_setting('t.s2')::uuid), 'https://maps.app.goo.gl/NewLink1', 'new sales get the new one');

-- 7. Refunded in full, or with no frozen receipt copy: not asked.
select set_config('t.s3', pg_temp.sell('gr-3')::text, false);
select set_config('t.s4', pg_temp.sell('gr-4')::text, false);
select pg_temp.as_admin();
update sales set refunded_minor = total_minor where id = current_setting('t.s3')::uuid;
alter table sales disable trigger sales_issued_kept;
update sales set tax_snapshot = null where id = current_setting('t.s4')::uuid;
alter table sales enable trigger sales_issued_kept;
select is(pg_temp.ask(current_setting('t.s3')::uuid), null, 'a sale refunded in full is not asked');
select is(pg_temp.ask(current_setting('t.s4')::uuid), null, 'nor one without a frozen receipt copy');

-- 8. Off again: nothing new is asked; turned on again, sales from the time it was off stay out.
select pg_temp.as_user('a0');
select is(set_branch_google_review(current_setting('t.bra')::uuid, 'https://maps.app.goo.gl/NewLink1', false) ->> 'on', 'false',
          'the owner turns the line off, keeping the link');
select set_config('t.s5', pg_temp.sell('gr-5')::text, false);
select is(pg_temp.ask(current_setting('t.s5')::uuid), null, 'while off, a new sale is not asked');
select pg_temp.as_admin();
update sales set created_at = now() - interval '1 minute' where id = current_setting('t.s5')::uuid;
select pg_temp.as_user('a0');
select set_branch_google_review(current_setting('t.bra')::uuid, 'https://maps.app.goo.gl/NewLink1', true);
select is(pg_temp.ask(current_setting('t.s5')::uuid), null, 'turned on again: the sale from while it was off stays out');

-- 9. Who may ask: whoever may read the sale.
select set_config('t.s6', pg_temp.sell('gr-6', null, current_setting('t.ee1'))::text, false);
select set_config('t.s7', pg_temp.sell('gr-7', null, current_setting('t.ee2'))::text, false);
select is(pg_temp.ask(current_setting('t.s6')::uuid, 'e1'), 'https://maps.app.goo.gl/NewLink1', 'a stylist, for their own sale');
select throws_ok($$ select pg_temp.ask(current_setting('t.s7')::uuid, 'e1') $$, '42501', 'not_allowed', 'not for another stylist''s');
select is(pg_temp.ask(current_setting('t.s7')::uuid, 'c1'), 'https://maps.app.goo.gl/NewLink1', 'the front desk, for any at the branch');
select set_config('t.s8', pg_temp.sell('gr-8')::text, false);
select pg_temp.as_admin();
update sales set employee_id = null where id = current_setting('t.s8')::uuid;
select throws_ok($$ select pg_temp.ask(current_setting('t.s8')::uuid, 'e1') $$, '42501', 'not_allowed',
                 'nor for a sale with no stylist named');
select throws_ok($$ select pg_temp.ask(current_setting('t.s2')::uuid, 'd2') $$, '42501', 'not_allowed',
                 'not a manager of another branch');
select throws_ok($$ select pg_temp.ask(current_setting('t.s2')::uuid, 'b0') $$, '42501', 'not_allowed', 'nor another salon');
select pg_temp.as_anon();
select throws_ok($$ select receipt_review_link(current_setting('t.s2')::uuid) $$, '42501', null, 'nor a visitor');

-- 10. The receipt link page shows the kept link, and nothing for a sale not asked.
select pg_temp.as_admin();
select set_config('t.tok1', (select receipt_token from sales where id = current_setting('t.s1')::uuid), false);
select set_config('t.tokx2', (select receipt_token from sales where id = current_setting('t.x2')::uuid), false);
select pg_temp.as_anon();
select is(public_receipt(current_setting('t.tok1')) -> 'sale' ->> 'review_link', 'https://g.page/r/CabcDEF123/review',
          'the link page shows the link the receipt carried');
select is(public_receipt(current_setting('t.tokx2')) -> 'sale' ->> 'review_link', null, 'and none for a sale not asked');

select * from finish();
rollback;
