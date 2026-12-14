-- Home's cash closing figures (migration 157, Arafath's answers to the A-to-Z report): the day of the last count, and
-- the days older than the last week that had cash and were never closed (how many, and the oldest).
begin;
create extension if not exists pgtap with schema extensions;
select set_config('salon.plan_check', 'off', false);
select plan(16);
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

-- Cash on days 30, 20 and 10 before today (none of them closed) and on day 3 (the last week).
select pg_temp.as_admin();
grant execute on function public.drawer_cash_on(uuid, date) to authenticated;
select pg_temp.cash_in(30); select pg_temp.cash_in(20); select pg_temp.cash_in(10); select pg_temp.cash_in(3);

select pg_temp.as_owner();
select is(pg_temp.closing() -> 'last_count', 'null'::jsonb, 'never counted: no last count');
select is((pg_temp.closing() -> 'unclosed_older' ->> 'count')::int, 3, 'three days older than a week were never closed');
select is(pg_temp.closing() -> 'unclosed_older' ->> 'oldest', pg_temp.day(30), 'the oldest of them is 30 days ago');
select is(pg_temp.closing() -> 'unclosed_days', jsonb_build_array(pg_temp.day(3)), 'the last week''s day is listed as before');

-- A draft is not a count.
select lives_ok($$ select pg_temp.count_day(20, false) $$, 'a count for 20 days ago saved as a draft');
select is(pg_temp.closing() -> 'last_count', 'null'::jsonb, 'a draft does not make a last count');
select is((pg_temp.closing() -> 'unclosed_older' ->> 'count')::int, 3, 'and leaves the old days open');

-- Closing 20 days ago takes in the day before it: only day 10 stays open among the old ones.
select lives_ok($$ select pg_temp.count_day(20, true) $$, 'the owner counts and sends 20 days ago');
select is(pg_temp.closing() ->> 'last_count', pg_temp.day(20), 'the last count is that day, while it waits for approval');
select is((pg_temp.closing() -> 'unclosed_older' ->> 'count')::int, 1, 'one old day is still open');
select is(pg_temp.closing() -> 'unclosed_older' ->> 'oldest', pg_temp.day(10), 'and it is 10 days ago');

-- Closing day 3 (after approving day 20: days close in order) takes in every day before it.
select lives_ok($$ select approve_cash_closing((select id from cash_closings
  where branch_id = current_setting('t.br')::uuid and business_date = (pg_temp.day(20))::date)) $$, 'the owner approves it');
select lives_ok($$ select pg_temp.count_day(3, true) $$, 'the owner counts and sends 3 days ago');
select is(pg_temp.closing() ->> 'last_count', pg_temp.day(3), 'the last count is 3 days ago');
select is((pg_temp.closing() -> 'unclosed_older' ->> 'count')::int, 0, 'no old day is left open');
select is(pg_temp.closing() -> 'unclosed_days', '[]'::jsonb, 'nor any day of the last week');

select * from finish();
rollback;
