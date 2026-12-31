-- Home's cash closing figures (migration 157, the owner's answers to the A-to-Z report): the day of the last approved
-- count and whether the expected cash carries an earlier day (only approving resets it), and the days older than the
-- last week that had cash and were never closed (how many, and the oldest), with no day missed or counted twice at
-- the 7-day boundary.
begin;
create extension if not exists pgtap with schema extensions;
select set_config('salon.plan_check', 'off', false);
select plan(32);
grant execute on function public.branch_today(uuid) to authenticated;

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
values ('00000000-0000-0000-0000-0000000157a1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
        'earlier-owner@test.local', crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}', '{}');

create function pg_temp.as_owner() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000157a1',
                                                            'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function pg_temp.as_admin() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end $$;
-- AED 10.00 put in the drawer by the owner, n days ago.
create function pg_temp.cash_in(n int) returns uuid language sql as $$
  select post_journal(current_setting('t.b')::uuid, current_setting('t.br')::uuid,
    branch_today(current_setting('t.br')::uuid) - n, 'cash_added', null, 'test cash', null,
    '[{"account":"cash","debit":1000},{"account":"owner_equity","credit":1000}]')
$$;
create function pg_temp.closing() returns jsonb language sql as $$
  select dashboard_today(current_setting('t.br')::uuid) -> 'closing'
$$;
create function pg_temp.day(n int) returns text language sql as $$
  select (branch_today(current_setting('t.br')::uuid) - n)::text
$$;
create function pg_temp.count_day(n int, p_submit boolean) returns jsonb language sql as $$
  select submit_cash_count(jsonb_build_object('branch_id', current_setting('t.br'), 'business_date', pg_temp.day(n),
    'counted_cash_minor', public.drawer_cash_on(current_setting('t.br')::uuid, (pg_temp.day(n))::date),
    'submit', p_submit, 'drawer_closed_confirmed', true))
$$;

select pg_temp.as_owner();
select set_config('t.b', (create_business('{"business_name":"Earlier Days Salon","owner_name":"Owner","mode":"gents",
  "vat_mode":"off"}') ->> 'business_id'), false);
select set_config('t.br', (select id::text from branches where business_id = current_setting('t.b')::uuid), false);

-- Cash on days 30, 20, 10, 8 and 7 before today (none of them closed) and on day 3.
select pg_temp.as_admin();
grant execute on function public.drawer_cash_on(uuid, date) to authenticated;
select pg_temp.cash_in(30); select pg_temp.cash_in(20); select pg_temp.cash_in(10);
select pg_temp.cash_in(8); select pg_temp.cash_in(7); select pg_temp.cash_in(3);

select pg_temp.as_owner();
select is(pg_temp.closing() -> 'last_count', 'null'::jsonb, 'never counted: no last count');
select is(pg_temp.closing() -> 'earlier_cash', 'true'::jsonb, 'the expected cash carries earlier days');
select is((pg_temp.closing() -> 'unclosed_older' ->> 'count')::int, 4, 'four days older than a week were never closed');
select is(pg_temp.closing() -> 'unclosed_older' ->> 'oldest', pg_temp.day(30), 'the oldest of them is 30 days ago');
-- The 7-day boundary: 7 days back is the last week's, 8 days back is older; each cash day is counted once.
select is(pg_temp.closing() -> 'unclosed_days', jsonb_build_array(pg_temp.day(7), pg_temp.day(3)),
          'the last week lists 7 and 3 days ago (7 days back included)');
select is((pg_temp.closing() -> 'unclosed_older' ->> 'count')::int
          + jsonb_array_length(pg_temp.closing() -> 'unclosed_days'), 6, 'all six cash days are counted, each once');

-- A draft is not a count.
select lives_ok($$ select pg_temp.count_day(20, false) $$, 'a count for 20 days ago saved as a draft');
select is(pg_temp.closing() -> 'last_count', 'null'::jsonb, 'a draft does not make a last count');
select is((pg_temp.closing() -> 'unclosed_older' ->> 'count')::int, 4, 'and leaves the old days open');

-- Sent in, waiting for approval: the drawer is not reset yet, so it is not the last count; the days up to it can no
-- longer be closed on their own (as in the last week's list), so the old-days alert leaves them out.
select lives_ok($$ select pg_temp.count_day(20, true) $$, 'the owner counts and sends 20 days ago');
select is(pg_temp.closing() -> 'last_count', 'null'::jsonb, 'a count waiting for approval is not the last count');
select is(pg_temp.closing() -> 'earlier_cash', 'true'::jsonb, 'the expected cash still carries earlier days');
select is((pg_temp.closing() -> 'unclosed_older' ->> 'count')::int, 2, 'two old days can still be closed');
select is(pg_temp.closing() -> 'unclosed_older' ->> 'oldest', pg_temp.day(10), 'the oldest is 10 days ago');

-- Sent back: a draft again, so the old days are open again.
select lives_ok($$ select return_cash_closing((select id from cash_closings
  where branch_id = current_setting('t.br')::uuid and business_date = (pg_temp.day(20))::date), 'recount please') $$,
  'the count is sent back');
select is(pg_temp.closing() -> 'last_count', 'null'::jsonb, 'a count sent back is not the last count');
select is((pg_temp.closing() -> 'unclosed_older' ->> 'count')::int, 4, 'the four old days are open again');

-- Sent again and approved: the last count.
select lives_ok($$ select pg_temp.count_day(20, true) $$, 'the owner sends 20 days ago again');
select lives_ok($$ select approve_cash_closing((select id from cash_closings
  where branch_id = current_setting('t.br')::uuid and business_date = (pg_temp.day(20))::date)) $$, 'and approves it');
select is(pg_temp.closing() ->> 'last_count', pg_temp.day(20), 'the last count is 20 days ago');
select is(pg_temp.closing() -> 'earlier_cash', 'true'::jsonb, 'days after it still carry cash');
select is((pg_temp.closing() -> 'unclosed_older' ->> 'count')::int, 2, 'two old days are still open (10 and 8 days ago)');

-- Day 3 sent in: the days before it leave both alerts, but the drawer still carries them until it is approved.
select lives_ok($$ select pg_temp.count_day(3, true) $$, 'the owner counts and sends 3 days ago');
select is(pg_temp.closing() ->> 'last_count', pg_temp.day(20), 'the last count stays 20 days ago until approval');
select is(pg_temp.closing() -> 'earlier_cash', 'true'::jsonb, 'and the expected cash still carries earlier days');
select is((pg_temp.closing() -> 'unclosed_older' ->> 'count')::int, 0, 'no old day is left to close');
select is(pg_temp.closing() -> 'unclosed_days', '[]'::jsonb, 'nor any day of the last week');

-- Approved: the drawer is reset; nothing earlier is carried. Cash today is not an earlier day.
select lives_ok($$ select approve_cash_closing((select id from cash_closings
  where branch_id = current_setting('t.br')::uuid and business_date = (pg_temp.day(3))::date)) $$, 'the owner approves it');
select is(pg_temp.closing() ->> 'last_count', pg_temp.day(3), 'the last count is 3 days ago');
select is(pg_temp.closing() -> 'earlier_cash', 'false'::jsonb, 'the expected cash carries no earlier day');
select pg_temp.as_admin();
select pg_temp.cash_in(0);
select pg_temp.as_owner();
select is(pg_temp.closing() -> 'earlier_cash', 'false'::jsonb, 'cash taken today does not change that');
select is((pg_temp.closing() -> 'unclosed_older' ->> 'count')::int, 0, 'still no old day open');

select * from finish();
rollback;
