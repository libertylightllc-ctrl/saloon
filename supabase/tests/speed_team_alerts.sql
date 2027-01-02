-- Not a test file: how long the job of the team alerts takes with 300 salons and 3,000 staff (run by hand, on a test computer).
-- Made-up rows, written without triggers. OLD = every person is worked out; NEW = the file as it is. Both must say the same.
\set ON_ERROR_STOP on
set session_replication_role = replica;
insert into businesses (id, name, code, timezone) select md5('b' || n)::uuid, 'Speed ' || n, 'spd' || (1000 + n), 'Asia/Dubai' from generate_series(1, 300) n;
insert into branches (id, business_id, name, mode, opening_hours) select md5('r' || n)::uuid, md5('b' || n)::uuid, 'Branch ' || n, 'gents', '{"days":[0,1,2,3,4,5,6],"open":"08:00","close":"23:00"}' from generate_series(1, 300) n;
insert into members (id, user_id, business_id, role, display_name, username) select md5('o' || n)::uuid, gen_random_uuid(), md5('b' || n)::uuid, 'owner', 'Owner ' || n, 'owner-s' || n from generate_series(1, 300) n;
insert into members (id, user_id, business_id, role, display_name, username) select md5('g' || n)::uuid, gen_random_uuid(), md5('b' || n)::uuid, 'manager', 'Manager ' || n, 'manager-s' || n from generate_series(1, 300) n;
insert into member_branches (member_id, branch_id) select md5('g' || n)::uuid, md5('r' || n)::uuid from generate_series(1, 300) n;
insert into employees (id, business_id, branch_id, full_name, role_title, started_on)
select md5('e' || n)::uuid, md5('b' || (n % 300 + 1))::uuid, md5('r' || (n % 300 + 1))::uuid, 'Person ' || n, 'staff', '2026-01-01' from generate_series(1, 3000) n;
-- Six days a week; every seventh person works at night.
insert into rosters (employee_id, business_id, weekday, start_time, end_time)
select md5('e' || n)::uuid, md5('b' || (n % 300 + 1))::uuid, d, case when n % 7 = 0 then '20:00' else '09:00' end::time, case when n % 7 = 0 then '04:00' else '18:00' end::time
from generate_series(1, 3000) n, generate_series(0, 6) d where d <> n % 7;
insert into attendance (business_id, branch_id, employee_id, business_date, clock_in, clock_out)
select e.business_id, e.branch_id, e.id, (now() at time zone 'Asia/Dubai')::date - d, ((now() at time zone 'Asia/Dubai')::date - d + time '09:00') at time zone 'Asia/Dubai', ((now() at time zone 'Asia/Dubai')::date - d + time '18:00') at time zone 'Asia/Dubai'
from employees e, generate_series(1, 60) d where e.full_name like 'Person %';
-- Leave, half days, breaks, Special Hours in some salons.
insert into leaves (business_id, branch_id, employee_id, leave_type_id, start_date, end_date, half, pay, status)
select e.business_id, e.branch_id, e.id, gen_random_uuid(), (now() at time zone 'Asia/Dubai')::date, (now() at time zone 'Asia/Dubai')::date, case when right(e.full_name, 2) = '13' then 'morning' when right(e.full_name, 2) = '23' then 'afternoon' end, 'full', 'approved'
from employees e where e.full_name like 'Person %' and right(e.full_name, 2) in ('13', '23', '33');
insert into special_hours (business_id, branch_id, group_id, kind, name, from_date, to_date)
select md5('b' || n)::uuid, md5('r' || n)::uuid, gen_random_uuid(), 'closed', 'Holiday', (now() at time zone 'Asia/Dubai')::date, (now() at time zone 'Asia/Dubai')::date from generate_series(1, 300, 20) n;
insert into branch_breaks (business_id, branch_id, key, weekdays, from_min, to_min) select md5('b' || n)::uuid, md5('r' || n)::uuid, 'lunch', '{0,1,2,3,4,5,6}', 530, 570 from generate_series(2, 300, 10) n;
set session_replication_role = origin;
analyze;
create sequence public.speed_runs;
create function pg_temp.at(p text) returns timestamptz language sql as $$ select ((now() at time zone 'Asia/Dubai')::date + p::time) at time zone 'Asia/Dubai' $$;
-- Every person worked out, without the quick questions first.
create function pg_temp.slow(p_now timestamptz) returns table (employee_id uuid, day date) language sql as $$
  select e.id, s.shift_start::date from branches x join employees e on e.branch_id = x.id cross join lateral (select p_now at time zone public.branch_tz(x.id) as at, public.not_in_after(x.id) as after) b
  cross join lateral public.shift_at(e.id, b.at) s
  where x.name like 'Branch %' and e.active and b.at >= s.shift_start + make_interval(mins => b.after) and b.at < s.shift_end and b.at < s.shift_start + make_interval(mins => b.after + 120)
    and not exists (select 1 from attendance a where a.employee_id = e.id and (a.business_date = s.shift_start::date or a.clock_in > (s.shift_start at time zone 'Asia/Dubai') - interval '6 hours')) $$;
create temp table speed (look text, old_ms numeric, new_ms numeric, people int, same boolean);
create function pg_temp.measure(p_look text, p_now timestamptz) returns void language plpgsql as $$
declare t timestamptz; v_old numeric; v_new numeric; v_n int; v_same boolean;
begin
  t := clock_timestamp(); create temp table old_way as select * from pg_temp.slow(p_now); v_old := extract(epoch from clock_timestamp() - t) * 1000;
  delete from team_not_in; delete from notifications where type like 'staff_%'; delete from team_alert_sent;
  t := clock_timestamp(); perform send_team_alerts(p_now); v_new := extract(epoch from clock_timestamp() - t) * 1000;
  select count(*) into v_n from team_not_in;
  select not exists ((select * from old_way except select n.employee_id, n.day from team_not_in n) union all (select n.employee_id, n.day from team_not_in n except select * from old_way)) into v_same;
  drop table old_way;
  insert into speed values (p_look, round(v_old), round(v_new), v_n, v_same);
end $$;
-- Nobody came at all: the worst morning.
select pg_temp.measure('9:16 AM, nobody came', pg_temp.at('09:16'));
do $$ declare t timestamptz := clock_timestamp(); begin perform send_team_alerts(pg_temp.at('09:21')); raise notice 'SPEED 9:21 AM, the next look, still nobody came: % ms', round(extract(epoch from clock_timestamp() - t) * 1000); end $$;
-- Now nine of ten came.
set session_replication_role = replica;
insert into attendance (business_id, branch_id, employee_id, business_date, clock_in)
select e.business_id, e.branch_id, e.id, (now() at time zone 'Asia/Dubai')::date, pg_temp.at('08:55') from employees e where e.full_name like 'Person %' and right(e.full_name, 1) <> '3';
set session_replication_role = origin;
analyze attendance;
select pg_temp.measure('9:16 AM, one of ten missing', pg_temp.at('09:16'));
select pg_temp.measure('9:46 AM, where a break ended at 9:30', pg_temp.at('09:46'));
select pg_temp.measure('1:00 PM, a normal look', pg_temp.at('13:00'));
select pg_temp.measure('4:00 PM, after 6 hours', pg_temp.at('16:00'));
select pg_temp.measure('8:16 PM, night shifts begin', pg_temp.at('20:16'));
select pg_temp.measure('2:00 AM', pg_temp.at('02:00'));
select 'SPEED ' || look || ' | every person ' || old_ms || ' ms | new ' || new_ms || ' ms | not in yet ' || people || ' | same ' || same from speed;
-- Six hundred clock-ins at once.
delete from team_alert_queue;
insert into team_alert_prefs (member_id, business_id, clocked_in, clocked_out) select id, business_id, true, true from members where display_name like 'Owner %' on conflict (member_id) do update set clocked_in = true;
delete from attendance where business_date = (now() at time zone 'Asia/Dubai')::date; delete from team_alert_sent;
do $$ declare t timestamptz := clock_timestamp(); begin
  insert into attendance (business_id, branch_id, employee_id, business_date, clock_in) select business_id, branch_id, id, (now() at time zone 'Asia/Dubai')::date, now() from employees where full_name like 'Person %' limit 600;
  raise notice 'SPEED one clock-in with its note: % ms', round((extract(epoch from clock_timestamp() - t) * 1000 / 600)::numeric, 2);
  t := clock_timestamp(); perform send_team_alerts(now()); raise notice 'SPEED 600 clock-ins told: % ms', round(extract(epoch from clock_timestamp() - t) * 1000);
end $$;
