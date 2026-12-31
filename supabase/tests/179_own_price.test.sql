-- The price for the visitor's own country (migrations 249 and 250): the database reads the country from the connection;
-- nobody can ask for another country's lower price, and the whole list is closed.
begin;
create extension if not exists pgtap with schema extensions;
select plan(25);

update platform_settings set new_plans_on = true where id;
create function pg_temp.from_country(p text) returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.headers', case when p is null then '{"host":"x"}' else json_build_object('cf-ipcountry', p)::text end, true);
  perform set_config('request.jwt.claims', '{"role": "anon"}', true);
  perform set_config('role', 'anon', true);
end $$;
create function pg_temp.starter(r jsonb) returns bigint language sql as $$
  select (x ->> 'branch_minor')::bigint from jsonb_array_elements(case when jsonb_typeof(r -> 'plans') = 'array' then r -> 'plans' else '[]' end) x
  where x ->> 'plan' = 'starter' and x ->> 'months' = '3'
$$;
create temp table want on commit drop as
  select (select branch_minor from current_plan_prices() where price_list = 'standard' and plan = 'starter' and months = 3) as std,
         (select branch_minor from current_plan_prices() where price_list = 'lower' and plan = 'starter' and months = 3) as low;
grant select on want to anon, authenticated;
select ok((select std > low from want), 'the two prices differ, so the checks below mean something');

select pg_temp.from_country('AE');
select is(pg_temp.starter(public_prices()), (select std from want), 'the UAE sees its price');
select is(jsonb_array_length(public_prices() -> 'plans'), 9, 'three plans and three lengths, one price each');
select is(public_prices() ->> 'known', 'true', 'the country is known');
select is((select array_agg(k order by k) from jsonb_object_keys(public_prices()) k),
  array['included_people', 'known', 'new_plans', 'plans', 'prices', 'public_free_days'], 'no country and no second list in the answer');
select is((select array_agg(distinct k order by k) from jsonb_array_elements(public_prices() -> 'plans') x, jsonb_object_keys(x) k),
  array['branch_minor', 'included_people', 'months', 'person_minor', 'plan'], 'a price does not say which list it is from');
select is(pg_temp.starter(public_prices('GB')), (select std from want), 'choosing a country with the standard price always shows it');
select is(public_prices('IN') -> 'plans', 'null'::jsonb, 'a visitor in the UAE who chooses India gets no price');
select is(public_prices('PK') -> 'plans', 'null'::jsonb, 'nor for Pakistan');
select is(public_prices(' in ') -> 'plans', 'null'::jsonb, 'nor written another way');

select pg_temp.from_country('IN');
select is(pg_temp.starter(public_prices()), (select low from want), 'India sees its own price');
select is(pg_temp.starter(public_prices('IN')), (select low from want), 'also when India is chosen');
select is(public_prices('PK') -> 'plans', 'null'::jsonb, 'India chooses Pakistan: no price');
select is(pg_temp.starter(public_prices('AE')), (select std from want), 'India chooses the UAE: the UAE price');

select pg_temp.from_country(null);
select is(pg_temp.starter(public_prices()), (select std from want), 'an unknown country sees the standard price');
select is(public_prices() ->> 'known', 'false', 'and the answer says so');
select is(public_prices('IN') -> 'plans', 'null'::jsonb, 'an unknown country that chooses India gets no price');
select pg_temp.from_country('XX');
select is(public_prices() ->> 'known', 'false', 'XX means unknown');
select pg_temp.from_country('T1');
select is(public_prices() ->> 'known', 'false', 'so does the Tor network');
select pg_temp.from_country('India');
select is(public_prices() ->> 'known', 'false', 'and anything that is not two letters');

select pg_temp.from_country('IN');
select throws_ok($$ select price_list() $$, '42501', null, 'a visitor cannot read the whole list');
select throws_ok($$ select request_country() $$, '42501', null, 'or ask for the country on its own');
select set_config('role', 'postgres', true);
select set_config('role', 'authenticated', true);
select throws_ok($$ select price_list() $$, '42501', null, 'nor can somebody signed in');
select set_config('role', 'postgres', true);
select set_config('role', 'service_role', true);
select ok(price_list() ? 'lower_countries', 'our own server functions still read it');
select set_config('role', 'postgres', true);
select set_config('request.headers', '', true);
select is(pg_temp.starter(public_prices()), (select std from want), 'without a request (a job) it is the standard price');

select * from finish();
rollback;
