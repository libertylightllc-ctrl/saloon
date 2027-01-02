-- Alerts about the team (migration 20270106000258): who hears what and when, and who never does.
begin;
create extension if not exists pgtap with schema extensions;
select set_config('salon.plan_check', 'off', false);
select no_plan();
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000001850' || n)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated',
       'authenticated', 'team-185-' || n || '@test.local', crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}', '{}'
from unnest(array['a0', 'd1', 'd2', 'c1', 'e1', 'e2', 'f1', 'b0']) n;
create function pg_temp.as_user(p text, p_session uuid default null) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', ('00000000-0000-0000-0000-0000001850' || p)::uuid,
    'role', 'authenticated', 'session_id', p_session)::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function pg_temp.as_admin() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end $$;
create function pg_temp.s(p text) returns uuid language sql as $$ select nullif(current_setting('t.' || p, true), '')::uuid $$;
create function pg_temp.put(p text, v text) returns void language sql as $$ select set_config('t.' || p, coalesce(v, ''), false) $$;
select pg_temp.as_user('b0');
select pg_temp.put('bz', create_business('{"business_name":"Elsewhere 185","owner_name":"Other","mode":"gents"}') ->> 'business_id');
select pg_temp.as_user('a0');
select pg_temp.put('b', create_business('{"business_name":"Alerts 185","owner_name":"Owner","mode":"gents"}') ->> 'business_id');
select pg_temp.as_admin();
select pg_temp.put('br', (select id::text from branches where business_id = pg_temp.s('b')));
select pg_temp.put('brz', (select id::text from branches where business_id = pg_temp.s('bz')));
select pg_temp.put('ma0', (select id::text from members where business_id = pg_temp.s('b') and role = 'owner'));
update businesses set timezone = 'Asia/Dubai' where id = pg_temp.s('b');
update branches set opening_hours = '{"days":[0,1,2,3,4,5,6],"open":"00:00","close":"23:30"}', name = 'Marina' where id = pg_temp.s('br');
with b as (insert into branches (business_id, name, mode, opening_hours)
           values (pg_temp.s('b'), 'Palm', 'gents', '{"days":[0,1,2,3,4,5,6],"open":"00:00","close":"23:30"}') returning id)
select pg_temp.put('br2', id::text) from b;
create function pg_temp.member(p_user text, p_role text, p_name text, p_branch text default 'br') returns void language plpgsql as $$
declare v uuid;
begin
  insert into members (business_id, user_id, role, display_name, username)
  values (pg_temp.s('b'), ('00000000-0000-0000-0000-0000001850' || p_user)::uuid, p_role::member_role, p_name, lower(p_name) || '185') returning id into v;
  perform pg_temp.put('m' || p_user, v::text);
  insert into member_branches (member_id, branch_id) values (v, pg_temp.s(p_branch));
  insert into employees (business_id, branch_id, member_id, full_name, role_title, started_on)
  values (pg_temp.s('b'), pg_temp.s(p_branch), v, p_name, case p_role when 'cashier' then 'cashier' when 'manager' then 'manager' else 'staff' end, '2026-01-01') returning id into v;
  perform pg_temp.put('e' || p_user, v::text);
end $$;
select pg_temp.member('d1', 'manager', 'Mona'), pg_temp.member('d2', 'manager', 'Maya', 'br2'), pg_temp.member('c1', 'cashier', 'Dina'),
       pg_temp.member('e1', 'staff', 'Sami'), pg_temp.member('e2', 'staff', 'Rami'), pg_temp.member('f1', 'staff', 'Zed', 'br2');
select pg_temp.put('today', branch_today(pg_temp.s('br'))::text);
create function pg_temp.day() returns date language sql as $$ select current_setting('t.today')::date $$;
-- A time of today (or so many days later) on the salon's own clock.
create function pg_temp.at(p_time text, p_days int default 0) returns timestamptz language sql as $$
  select (pg_temp.day() + p_days + p_time::time) at time zone 'Asia/Dubai' $$;
create function pg_temp.shift(p_who text, p_from text, p_to text) returns void language sql as $$
  insert into rosters (employee_id, business_id, weekday, start_time, end_time)
  select pg_temp.s(p_who), pg_temp.s('b'), d, p_from::time, p_to::time from generate_series(0, 6) d
  on conflict (employee_id, weekday) do update set start_time = excluded.start_time, end_time = excluded.end_time $$;
create function pg_temp.came(p_who text, p_at timestamptz, p_by text default null) returns void language sql as $$
  insert into attendance (business_id, branch_id, employee_id, business_date, clock_in, clock_in_by)
  select e.business_id, e.branch_id, e.id, (p_at at time zone 'Asia/Dubai')::date, p_at, coalesce(pg_temp.s(p_by), e.member_id) from employees e where e.id = pg_temp.s(p_who) $$;
-- What one person got of a kind: the names in it, oldest alert first.
create function pg_temp.got(p_member text, p_type text) returns text language sql as $$
  select coalesce(string_agg((select string_agg(x ->> 'name', ',') from jsonb_array_elements(n.data -> 'people') x), ' | ' order by n.created_at, n.dedupe_key), '')
  from notifications n where n.member_id = pg_temp.s(p_member) and n.type = p_type $$;
create function pg_temp.clean() returns void language sql as $$
  delete from notifications where business_id = pg_temp.s('b'); delete from team_not_in where business_id = pg_temp.s('b');
  delete from team_alert_queue where business_id = pg_temp.s('b'); delete from team_alert_sent; delete from attendance where business_id = pg_temp.s('b') and business_date >= pg_temp.day() - 1;
$$;

-- ── A branch that never used Clock In ───────────────────────────────────────────────────────────────────────────────
select pg_temp.shift('ee1', '09:00', '18:00'), pg_temp.shift('ee2', '09:00', '18:00');
select send_team_alerts(pg_temp.at('09:16'));
select is(pg_temp.got('ma0', 'staff_not_in'), '', 'nobody ever clocked in here: shifts alone bring no alert');
insert into attendance (business_id, branch_id, employee_id, business_date, clock_in, clock_out)
select e.business_id, e.branch_id, e.id, pg_temp.day() - 3, pg_temp.at('09:00', -3), pg_temp.at('18:00', -3) from employees e where e.id in (pg_temp.s('ee1'), pg_temp.s('ef1'));

-- ── Not in yet ──────────────────────────────────────────────────────────────────────────────────────────────────────
select is((select count(*)::int from team_alert_prefs where business_id = pg_temp.s('b')), 0, 'nobody saved anything: these are the switches as they start');
select pg_temp.came('ee2', pg_temp.at('08:58'));
select send_team_alerts(pg_temp.at('09:14'));
select is(pg_temp.got('ma0', 'staff_not_in'), '', 'after 14 minutes nothing');
select send_team_alerts(pg_temp.at('09:15'));
select is(array[pg_temp.got('ma0', 'staff_not_in'), pg_temp.got('md1', 'staff_not_in')], array['Sami', 'Sami'], 'after 15 minutes the owner and the manager hear it; who clocked in is not named');
select is(array[pg_temp.got('md2', 'staff_not_in'), pg_temp.got('mc1', 'staff_not_in'), pg_temp.got('me1', 'staff_not_in'), pg_temp.got('me2', 'staff_not_in')], array['', '', '', ''],
  'not the manager of the other branch, not the front desk, not the staff');
select send_team_alerts(pg_temp.at('09:20')); select send_team_alerts(pg_temp.at('10:40'));
select is(pg_temp.got('ma0', 'staff_not_in'), 'Sami', 'never told twice');
select is((select data -> 'people' -> 0 ->> 'at' from notifications where member_id = pg_temp.s('ma0') and type = 'staff_not_in')::timestamptz, pg_temp.at('09:00'), 'with the time the shift began');
select is((select array[data ->> 'tz', data ->> 'branch'] from notifications where member_id = pg_temp.s('ma0') and type = 'staff_not_in'), array['Asia/Dubai', 'Marina'], 'the salon''s own time zone, and the branch');
select pg_temp.came('ee1', pg_temp.at('09:25'));
select is(send_team_alerts(pg_temp.at('10:45')), 0, 'came after all: no second alert');
select is((select (data -> 'people' -> 0 ->> 'came')::timestamptz from notifications where member_id = pg_temp.s('ma0') and type = 'staff_not_in'), pg_temp.at('09:25'), 'but the time stands under the first one');

select pg_temp.clean();
select send_team_alerts(pg_temp.at('11:16'));
select is(pg_temp.got('ma0', 'staff_not_in'), '', 'a job that stood still for two hours says nothing any more');
select pg_temp.came('ee1', pg_temp.at('09:00')), pg_temp.came('ee2', pg_temp.at('09:00'));
select send_team_alerts(pg_temp.at('09:15'));
select is(pg_temp.got('ma0', 'staff_not_in'), '', 'everybody in: nothing');

-- The branch counts late after 20 minutes.
select pg_temp.clean();
update branches set settings = settings || '{"late_grace_min": 20}' where id = pg_temp.s('br');
select send_team_alerts(pg_temp.at('09:19'));
select is(pg_temp.got('ma0', 'staff_not_in'), '', 'never before the salon''s own late time');
select send_team_alerts(pg_temp.at('09:20'));
select is(pg_temp.got('ma0', 'staff_not_in'), 'Rami,Sami', 'from then on, both in one alert');
update branches set settings = settings || '{"late_grace_min": 10, "not_in_after_min": 60}' where id = pg_temp.s('br');
select pg_temp.clean();
select send_team_alerts(pg_temp.at('09:59')); select is(pg_temp.got('ma0', 'staff_not_in'), '', 'the owner chose 60 minutes');
select send_team_alerts(pg_temp.at('10:00')); select is(pg_temp.got('ma0', 'staff_not_in'), 'Rami,Sami', 'and gets it then');
update branches set settings = settings - 'not_in_after_min' where id = pg_temp.s('br');

-- Day off, leave, half a day, a closed day.
select pg_temp.clean();
delete from rosters where employee_id = pg_temp.s('ee2') and weekday = extract(dow from pg_temp.day());
insert into leaves (business_id, branch_id, employee_id, leave_type_id, start_date, end_date, pay, status)
select pg_temp.s('b'), pg_temp.s('br'), pg_temp.s('ee1'), (select id from leave_types where business_id = pg_temp.s('b') limit 1), pg_temp.day(), pg_temp.day(), 'full', 'approved';
select send_team_alerts(pg_temp.at('09:30'));
select is(pg_temp.got('ma0', 'staff_not_in'), '', 'not on a day off, not on leave');
update leaves set half = 'morning' where employee_id = pg_temp.s('ee1');
select send_team_alerts(pg_temp.at('09:30'));
select is(pg_temp.got('ma0', 'staff_not_in'), '', 'not in the morning of a free morning');
select pg_temp.put('half', (select shift_start::text from shift_at(pg_temp.s('ee1'), (pg_temp.day() + time '15:00'))));
select send_team_alerts((current_setting('t.half')::timestamp + interval '15 minutes') at time zone 'Asia/Dubai');
select is(pg_temp.got('ma0', 'staff_not_in'), 'Sami', 'but 15 minutes after the later start');
delete from leaves where employee_id = pg_temp.s('ee1');
select pg_temp.clean();
select pg_temp.shift('ee2', '09:00', '18:00');
insert into special_hours (business_id, branch_id, group_id, kind, name, from_date, to_date)
values (pg_temp.s('b'), pg_temp.s('br'), gen_random_uuid(), 'closed', 'Holiday', pg_temp.day(), pg_temp.day());
select send_team_alerts(pg_temp.at('09:30'));
select is(pg_temp.got('ma0', 'staff_not_in'), '', 'not when the salon is closed');
delete from special_hours where branch_id = pg_temp.s('br');
update employees set active = false where id = pg_temp.s('ee2');
select send_team_alerts(pg_temp.at('09:30'));
select is(pg_temp.got('ma0', 'staff_not_in'), 'Sami', 'nobody who left the team');
update employees set active = true where id = pg_temp.s('ee2');
select pg_temp.clean();
update members set active = false where id = pg_temp.s('me2');
select send_team_alerts(pg_temp.at('09:30'));
select is(pg_temp.got('ma0', 'staff_not_in'), 'Sami', 'nor anybody whose login is locked');
update members set active = true where id = pg_temp.s('me2');

-- A night shift goes on after midnight.
select pg_temp.clean();
select pg_temp.shift('ee1', '23:00', '06:00'), pg_temp.shift('ee2', '23:00', '06:00');
select pg_temp.came('ee2', pg_temp.at('22:55'));
select send_team_alerts(pg_temp.at('23:15'));
select is(pg_temp.got('ma0', 'staff_not_in'), 'Sami', 'a night shift');
select send_team_alerts(pg_temp.at('00:30', 1));
select is(pg_temp.got('ma0', 'staff_not_in'), 'Sami', 'after midnight who came before is not missing, and Sami is not told again');
select pg_temp.came('ee1', pg_temp.at('00:40', 1));
select send_team_alerts(pg_temp.at('00:45', 1));
select is((select (data -> 'people' -> 0 ->> 'came')::timestamptz from notifications where member_id = pg_temp.s('ma0') and type = 'staff_not_in'), pg_temp.at('00:40', 1), 'came after midnight');
select pg_temp.clean(); delete from attendance where business_id = pg_temp.s('b') and business_date > pg_temp.day();

-- Another time zone.
update businesses set timezone = 'Europe/London' where id = pg_temp.s('b');
select pg_temp.shift('ee1', '09:00', '18:00'), pg_temp.shift('ee2', '09:00', '18:00');
select send_team_alerts((pg_temp.day() + time '09:14') at time zone 'Europe/London');
select is(pg_temp.got('ma0', 'staff_not_in'), '', 'London: not before 9:15 there');
select send_team_alerts((pg_temp.day() + time '09:15') at time zone 'Europe/London');
select is(pg_temp.got('ma0', 'staff_not_in'), 'Rami,Sami', 'London: at 9:15 there');
update businesses set timezone = 'Asia/Dubai' where id = pg_temp.s('b');
select pg_temp.clean();

-- The manager is late too, and the other branch is its own matter.
select pg_temp.shift('ed1', '09:00', '18:00'), pg_temp.shift('ef1', '09:00', '18:00');
select send_team_alerts(pg_temp.at('09:15'));
select is(pg_temp.got('md1', 'staff_not_in'), 'Rami,Sami', 'a manager is not told about themselves');
select is(pg_temp.got('ma0', 'staff_not_in'), 'Mona,Rami,Sami | Zed', 'the owner gets one alert for each branch');
select is(pg_temp.got('md2', 'staff_not_in'), 'Zed', 'the other manager only their own branch');
delete from rosters where employee_id in (pg_temp.s('ed1'), pg_temp.s('ef1'));

-- ── The switches ────────────────────────────────────────────────────────────────────────────────────────────────────
select pg_temp.clean();
select pg_temp.as_user('a0');
select is((select array[x ->> 'not_in', x ->> 'clocked_in', x ->> 'clocked_out', x ->> 'new_device', x ->> 'after_min', x ->> 'late_min', x ->> 'clock_in_used'] from team_alerts(pg_temp.s('br')) x),
  array['true', 'false', 'false', 'true', '15', '10', 'true'], 'not in yet and new device are on, clock-ins and clock-outs off');
select is(save_team_alerts(pg_temp.s('br'), '{"clocked_in": true}') ->> 'not_in', 'true', 'one switch changes only itself');
select is(save_team_alerts(pg_temp.s('br'), '{"after_min": 30}') ->> 'after_min', '30', 'the owner chooses the minutes');
select throws_ok(format('select save_team_alerts(%L, %L)', pg_temp.s('br'), '{"after_min": 7}'), '22023', 'invalid_setting', 'only the five choices');
select is(save_team_alerts(pg_temp.s('br'), '{"after_min": 15}') ->> 'after_min', '15', 'and back');
select pg_temp.as_user('d1');
select is(team_alerts(pg_temp.s('br')) ->> 'clocked_in', 'false', 'a manager has switches of their own');
select throws_ok(format('select save_team_alerts(%L, %L)', pg_temp.s('br'), '{"after_min": 30}'), '42501', 'not_allowed', 'the minutes only the owner');
select throws_ok(format('select team_alerts(%L)', pg_temp.s('br2')), '42501', 'not_allowed', 'not the switches of another branch');
select is(save_team_alerts(pg_temp.s('br'), '{"clocked_in": true, "clocked_out": true}') ->> 'clocked_out', 'true', 'turned on by the manager');
select pg_temp.as_user('c1');
select throws_ok(format('select team_alerts(%L)', pg_temp.s('br')), '42501', 'not_allowed', 'the front desk sees no switches');
select throws_ok(format('select save_team_alerts(%L, %L)', pg_temp.s('br'), '{"clocked_in": true}'), '42501', 'not_allowed', 'and saves none');
select throws_ok('select * from team_alert_prefs', '42501', null, 'the table is closed');
select throws_ok('select * from salon_devices', '42501', null, 'the devices are closed');
select throws_ok('select send_team_alerts()', '42501', null, 'nobody starts the job');
select pg_temp.as_user('e1');
select throws_ok(format('select team_alerts(%L)', pg_temp.s('br')), '42501', 'not_allowed', 'a stylist sees no switches');
select pg_temp.as_user('b0');
select throws_ok(format('select team_alerts(%L)', pg_temp.s('br')), '42501', 'not_allowed', 'nor does another salon');
select pg_temp.as_admin();

-- ── Clocked in, clocked out ─────────────────────────────────────────────────────────────────────────────────────────
-- Only what happens now, by the real clock (Sami for these checks).
create function pg_temp.waiting() returns text language sql as $$
  select coalesce(string_agg(q.kind, ',' order by q.kind), '') from team_alert_queue q where q.business_id = pg_temp.s('b') and q.told is null $$;
create function pg_temp.outs() returns int language sql as $$ select count(*)::int from notifications where member_id = pg_temp.s('md1') and type = 'staff_clocked_out' $$;
create function pg_temp.out(p_at timestamptz) returns void language sql as $$
  update attendance set clock_out = p_at, clock_out_by = case when p_at is not null then pg_temp.s('me1') end where id = pg_temp.s('a1') $$;
select pg_temp.came('ee1', now() - interval '26 hours');
select pg_temp.put('a1', (select id::text from attendance where employee_id = pg_temp.s('ee1') order by created_at desc, clock_in desc limit 1));
select is(pg_temp.waiting(), '', 'an old day added by hand brings no "clocked in"');
select pg_temp.as_user('a0');
select lives_ok(format('select fix_clock_out(%L, %L)', pg_temp.s('a1'), now() - interval '18 hours'), 'the owner sets the clock-out somebody forgot yesterday');
select pg_temp.as_admin();
select is(pg_temp.waiting(), '', 'and nobody hears "clocked out"');
select pg_temp.as_user('a0');
select lives_ok(format('select fix_clock_out(%L, %L)', pg_temp.s('a1'), now() - interval '5 minutes'), 'a time that was there is corrected, even to one of just now');
select pg_temp.as_admin();
select is(pg_temp.waiting(), '', 'a corrected time is never news');
select pg_temp.clean(); delete from attendance where id = pg_temp.s('a1');
-- A shift closed by itself overnight, and its real time set the next day.
select pg_temp.came('ee1', now() - interval '20 hours');
select pg_temp.put('a1', (select id::text from attendance where employee_id = pg_temp.s('ee1') order by clock_in desc limit 1));
update attendance set clock_out = now() - interval '1 minute', no_clock_out = true where id = pg_temp.s('a1');
select is(pg_temp.waiting(), '', 'a shift closed by itself is not a clock-out');
update attendance set clock_out = now() - interval '10 hours', no_clock_out = false, clock_out_by = pg_temp.s('ma0') where id = pg_temp.s('a1');
select is(pg_temp.waiting(), '', 'nor is the real time set later');
delete from attendance where id = pg_temp.s('a1');
-- Where the line is: 30 minutes.
select pg_temp.came('ee1', now() - interval '31 minutes'); select is(pg_temp.waiting(), '', '31 minutes ago: not now');
delete from attendance where employee_id = pg_temp.s('ee1') and clock_in > now() - interval '1 day';
select pg_temp.came('ee1', now() - interval '29 minutes'); select is(pg_temp.waiting(), 'in', '29 minutes ago: now');
delete from attendance where employee_id = pg_temp.s('ee1') and clock_in > now() - interval '1 day';
-- Clocked out now, told once; then corrected, taken back, set again.
select pg_temp.came('ee1', now() - interval '8 hours');
select pg_temp.put('a1', (select id::text from attendance where employee_id = pg_temp.s('ee1') order by clock_in desc limit 1));
select pg_temp.out(now() - interval '20 minutes'); select is(pg_temp.waiting(), 'out', 'clocked out now: waits for the job');
select pg_temp.out(now() - interval '3 hours'); select is(pg_temp.waiting(), '', 'corrected to an old time before the job looked: nothing to tell');
select pg_temp.out(null); select pg_temp.out(now() - interval '20 minutes');
select send_team_alerts(now()); select is(pg_temp.outs(), 1, 'told once');
select pg_temp.out(now() - interval '10 minutes'); select send_team_alerts(now() + interval '20 minutes');
select is(pg_temp.outs(), 1, 'a corrected time brings no second alert');
select pg_temp.out(null); select pg_temp.out(now() - interval '2 minutes'); select send_team_alerts(now() + interval '40 minutes');
select is(pg_temp.outs(), 1, 'nor does taking it back and setting it again');
update team_alert_queue set told = now() - interval '2 hours' where attendance_id = pg_temp.s('a1') and kind = 'out';
select pg_temp.out(null); select pg_temp.out(now()); select send_team_alerts(now() + interval '60 minutes');
select is(pg_temp.outs(), 2, 'but who came back and worked on is told when they really leave');
select pg_temp.clean(); delete from attendance where id = pg_temp.s('a1');

-- Two managers in one branch: about a manager only the owner hears, of all three kinds.
insert into member_branches (member_id, branch_id) values (pg_temp.s('md2'), pg_temp.s('br'));
update team_alert_prefs set clocked_in = true, clocked_out = true where business_id = pg_temp.s('b');
insert into team_alert_prefs (member_id, business_id, clocked_in, clocked_out) values (pg_temp.s('md2'), pg_temp.s('b'), true, true)
  on conflict (member_id) do update set clocked_in = true, clocked_out = true;
create or replace function public.is_now(p_at timestamptz) returns boolean language sql stable as $$ select true $$; -- From here on the tests have their own clock.
select pg_temp.shift('ed1', '09:00', '18:00'), pg_temp.came('ee1', pg_temp.at('08:50')), pg_temp.came('ee2', pg_temp.at('08:50'));
select send_team_alerts(pg_temp.at('09:15'));
select is(array[pg_temp.got('ma0', 'staff_not_in'), pg_temp.got('md1', 'staff_not_in'), pg_temp.got('md2', 'staff_not_in')], array['Mona', '', ''], 'a manager not in yet: only the owner hears it');
select is(array[pg_temp.got('md1', 'staff_clocked_in'), pg_temp.got('md2', 'staff_clocked_in')], array['Rami,Sami', 'Rami,Sami'], 'about the team both managers hear');
select pg_temp.came('ed1', pg_temp.at('09:30')); select send_team_alerts(pg_temp.at('09:40'));
select is(array[pg_temp.got('ma0', 'staff_clocked_in'), pg_temp.got('md2', 'staff_clocked_in')], array['Rami,Sami | Mona', 'Rami,Sami'], 'a manager clocked in: only the owner');
update attendance set clock_out = pg_temp.at('18:00'), clock_out_by = pg_temp.s('md1') where employee_id = pg_temp.s('ed1') and business_date = pg_temp.day();
select send_team_alerts(pg_temp.at('18:05'));
select is(array[pg_temp.got('ma0', 'staff_clocked_out'), pg_temp.got('md2', 'staff_clocked_out')], array['Mona', ''], 'a manager clocked out: only the owner');
delete from member_branches where member_id = pg_temp.s('md2') and branch_id = pg_temp.s('br');
delete from team_alert_prefs where member_id = pg_temp.s('md2'); delete from rosters where employee_id = pg_temp.s('ed1');
update team_alert_prefs set clocked_out = false where member_id = pg_temp.s('ma0');
select pg_temp.clean();

select pg_temp.came('ee1', pg_temp.at('09:00'));
select is((select count(*)::int from notifications where type = 'staff_clocked_in'), 0, 'clocking in itself sends nothing');
select send_team_alerts(pg_temp.at('09:05'));
select is(array[pg_temp.got('ma0', 'staff_clocked_in'), pg_temp.got('md1', 'staff_clocked_in')], array['Sami', 'Sami'], 'the next look tells both');
select pg_temp.came('ee2', pg_temp.at('09:06'), 'md1'), pg_temp.came('ec1', pg_temp.at('09:07'));
select send_team_alerts(pg_temp.at('09:10'));
select is(pg_temp.got('ma0', 'staff_clocked_in'), 'Sami', 'not more than one in 15 minutes');
select send_team_alerts(pg_temp.at('09:20'));
select is(pg_temp.got('ma0', 'staff_clocked_in'), 'Sami | Rami,Dina', 'then everybody since in one alert');
select is(pg_temp.got('md1', 'staff_clocked_in'), 'Sami | Dina', 'the manager not about whom they clocked in themselves');
select is(pg_temp.got('ma0', 'staff_not_in'), '', 'and nobody of them was missing');
update attendance set clock_out = pg_temp.at('13:00'), clock_out_by = pg_temp.s('me1') where employee_id = pg_temp.s('ee1') and business_date = pg_temp.day();
update attendance set clock_out = null, clock_out_by = null where employee_id = pg_temp.s('ee1') and business_date = pg_temp.day();
select send_team_alerts(pg_temp.at('13:05'));
select is(pg_temp.got('md1', 'staff_clocked_out'), '', 'a clock-out taken back before the look says nothing');
insert into attendance_breaks (business_id, branch_id, attendance_id, started_at, ended_at)
select business_id, branch_id, id, pg_temp.at('13:00'), pg_temp.at('13:30') from attendance where employee_id = pg_temp.s('ee1') and business_date = pg_temp.day();
update attendance set clock_out = pg_temp.at('18:00'), clock_out_by = pg_temp.s('me1') where employee_id = pg_temp.s('ee1') and business_date = pg_temp.day();
select send_team_alerts(pg_temp.at('18:05'));
select is(array[pg_temp.got('ma0', 'staff_clocked_out'), pg_temp.got('md1', 'staff_clocked_out')], array['', 'Sami'], 'clock-outs only for who turned them on');
select is((select data -> 'people' -> 0 ->> 'worked' from notifications where member_id = pg_temp.s('md1') and type = 'staff_clocked_out'), '510', 'with the minutes worked, without the break');

-- Thirty people at once.
select pg_temp.clean();
select pg_temp.as_user('a0');
select is(save_team_alerts(pg_temp.s('br'), '{"clocked_in": true, "not_in": true}') ->> 'clocked_in', 'true', 'on');
select pg_temp.as_admin();
with e as (insert into employees (business_id, branch_id, full_name, role_title, started_on)
           select pg_temp.s('b'), pg_temp.s('br'), 'Person ' || lpad(n::text, 2, '0'), 'staff', '2026-01-01' from generate_series(1, 30) n returning id)
insert into rosters (employee_id, business_id, weekday, start_time, end_time) select e.id, pg_temp.s('b'), d, '09:00', '18:00' from e, generate_series(0, 6) d;
select send_team_alerts(pg_temp.at('09:15'));
select is((select array[count(*), max(jsonb_array_length(data -> 'people'))]::int[] from notifications where member_id = pg_temp.s('ma0') and type = 'staff_not_in'), array[1, 32], 'thirty-two people missing: one alert');
insert into attendance (business_id, branch_id, employee_id, business_date, clock_in)
select business_id, branch_id, id, pg_temp.day(), pg_temp.at('09:16') from employees where full_name like 'Person %';
select send_team_alerts(pg_temp.at('09:20'));
select is((select array[count(*), max(jsonb_array_length(data -> 'people'))]::int[] from notifications where member_id = pg_temp.s('ma0') and type = 'staff_clocked_in'), array[1, 30], 'thirty clock-ins: one alert');
select is((select count(*)::int from jsonb_array_elements((select data -> 'people' from notifications where member_id = pg_temp.s('ma0') and type = 'staff_not_in')) x where x ? 'came'), 30, 'and thirty came after all');

-- Switched off, nobody waits for anything.
select pg_temp.clean();
update team_alert_prefs set not_in = false, clocked_in = false, clocked_out = false where business_id = pg_temp.s('b');
insert into team_alert_prefs (member_id, business_id, not_in) values (pg_temp.s('md1'), pg_temp.s('b'), false) on conflict (member_id) do update set not_in = false;
select pg_temp.came('ee1', pg_temp.at('09:00'));
select is((select count(*)::int from team_alert_queue where business_id = pg_temp.s('b')), 0, 'all off: nothing is written beside the clock-in');
select is(send_team_alerts(pg_temp.at('09:16')), 0, 'and nothing sent');
update team_alert_prefs set not_in = true, clocked_in = true where business_id = pg_temp.s('b');

-- An alert that fails never stops a clock-in.
alter table team_alert_queue rename to team_alert_queue_away;
select lives_ok($$select pg_temp.came('ee2', pg_temp.at('09:01'))$$, 'clocking in works even when the alert does not');
alter table team_alert_queue_away rename to team_alert_queue;

-- ── New device ──────────────────────────────────────────────────────────────────────────────────────────────────────
select pg_temp.clean();
create function pg_temp.device(p_user text, p_no int, p_label text default 'Chrome · Android', p_session uuid default null) returns void language plpgsql as $$
begin
  perform pg_temp.as_user(p_user, p_session);
  perform device_used(pg_temp.s('br'), lpad(to_hex(p_no), 32, '0'), p_label);
  perform pg_temp.as_admin();
end $$;
create function pg_temp.devices(p_member text) returns int language sql as $$ select count(*)::int from notifications where member_id = pg_temp.s(p_member) and type = 'staff_new_device' $$;
update platform_settings set team_alerts_since = now() - interval '1 hour' where id;
select pg_temp.device('a0', 1);
select is((select count(*)::int from notifications where type = 'staff_new_device'), 0, 'the owner''s own new device: noted, no alert');
select pg_temp.device('e1', 1);
select is(pg_temp.devices('ma0'), 0, 'a phone the salon already uses brings no alert');
select pg_temp.device('e1', 2);
select is(array[pg_temp.devices('ma0'), pg_temp.devices('md1'), pg_temp.devices('md2'), pg_temp.devices('mc1'), pg_temp.devices('me1')], array[1, 1, 0, 0, 0], 'a new one: the owner and the branch''s manager, nobody else');
select is((select array[data ->> 'name', data ->> 'device', entity_type, entity_id::text] from notifications where member_id = pg_temp.s('ma0') and type = 'staff_new_device'),
  array['Sami', 'Chrome · Android', 'employee', current_setting('t.ee1')], 'who and which kind of device; a tap opens the staff member');
select pg_temp.device('e1', 2);
select is(pg_temp.devices('ma0'), 1, 'once for each device');
select pg_temp.device('d1', 3);
select is(array[pg_temp.devices('ma0'), pg_temp.devices('md1')], array[2, 1], 'about a manager only the owner hears');
select pg_temp.device('e1', 4), pg_temp.device('e1', 5), pg_temp.device('e1', 6), pg_temp.device('e1', 7);
select is((select count(*)::int from notifications where member_id = pg_temp.s('ma0') and type = 'staff_new_device' and data ->> 'who' = current_setting('t.me1')), 3, 'a browser that forgets everything: at most 3 in a day');
select is((select count(*)::int from salon_devices where business_id = pg_temp.s('b') and device like '%00000000%'), 0, 'only the scrambled form is kept');
select pg_temp.device('e2', 8, '<b>https://evil.example</b>');
select is((select data ->> 'device' from notifications where member_id = pg_temp.s('ma0') and type = 'staff_new_device' and data ->> 'who' = current_setting('t.me2')), null, 'a made-up device name is not shown');
-- Signed in before these alerts existed.
insert into auth.sessions (id, user_id, created_at, updated_at) values ('00000000-0000-0000-0000-00000018509a', '00000000-0000-0000-0000-0000001850c1', now() - interval '3 days', now());
select pg_temp.device('c1', 9, 'Safari · iPhone', '00000000-0000-0000-0000-00000018509a');
select is((select count(*)::int from notifications where type = 'staff_new_device' and data ->> 'who' = current_setting('t.mc1')), 0, 'who was signed in before is noted quietly');
select pg_temp.as_user('b0');
select lives_ok(format('select device_used(%L, %L)', pg_temp.s('br'), repeat('a', 32)), 'another salon''s owner gets no answer');
select lives_ok(format('select device_used(%L, %L)', pg_temp.s('brz'), 'short'), 'nor does a wrong number');
select pg_temp.as_admin();
select is((select count(*)::int from salon_devices where business_id in (pg_temp.s('b'), pg_temp.s('bz')) and device = encode(extensions.digest(repeat('a', 32), 'sha256'), 'hex')), 0, 'and nothing was written');
update team_alert_prefs set new_device = false where member_id = pg_temp.s('ma0');
select pg_temp.device('e2', 10);
select is((select count(*)::int from notifications where member_id = pg_temp.s('ma0') and type = 'staff_new_device' and data ->> 'who' = current_setting('t.me2')), 1, 'switched off: no more');
update team_alert_prefs set new_device = true where member_id = pg_temp.s('ma0');

-- ── The Starter plan ────────────────────────────────────────────────────────────────────────────────────────────────
select pg_temp.clean();
create or replace function public.salon_plan(p_business uuid) returns text language sql stable security definer set search_path = public as $$ select 'starter'::text $$;
select pg_temp.came('ee1', pg_temp.at('09:00'));
select is((select count(*)::int from team_alert_queue where business_id = pg_temp.s('b')), 0, 'Starter: a clock-in is not noted');
select is(send_team_alerts(pg_temp.at('09:16')), 0, 'Starter: no "not in yet"');
insert into notifications (business_id, branch_id, member_id, type, title, body, data) values (pg_temp.s('b'), pg_temp.s('br'), pg_temp.s('ma0'), 'staff_clocked_in', 'x', 'x', '{}');
select is((select count(*)::int from notifications where type = 'staff_clocked_in' and business_id = pg_temp.s('b')), 0, 'Starter: one still on its way does not arrive');
select pg_temp.device('e2', 11);
select is(pg_temp.devices('ma0'), 1, 'Starter: New Device works');
select pg_temp.as_user('a0');
select is(team_alerts(pg_temp.s('br')) ->> 'attendance', 'false', 'Starter: the page knows');

-- ── Told once, and the clean-up ─────────────────────────────────────────────────────────────────────────────────────
select pg_temp.as_admin();
update platform_settings set team_alerts_since = now() + interval '1 minute' where id;
select pg_temp.as_user('a0');
select is(team_alerts(pg_temp.s('br')) ->> 'tell', 'true', 'the card on Home for an owner who was here before');
select is(save_team_alerts(pg_temp.s('br'), '{"told": true}') ->> 'tell', 'false', 'closed');
select is(team_alerts(pg_temp.s('br2')) ->> 'tell', 'false', 'in every branch and on every device');
select is(save_team_alerts(pg_temp.s('br'), '{"clocked_in": true}') ->> 'tell', 'false', 'and it stays closed');
select pg_temp.as_user('d1');
select is(team_alerts(pg_temp.s('br')) ->> 'tell', 'false', 'never for a manager');
select pg_temp.as_admin();
update platform_settings set team_alerts_since = now() - interval '1 hour' where id;
select pg_temp.as_user('b0');
select is(team_alerts(pg_temp.s('brz')) ->> 'tell', 'false', 'nor for a salon made later');
select pg_temp.as_admin();
select is((select count(*)::int from cron.job where jobname = 'team-alerts' and schedule = '*/5 * * * *'), 1, 'the job looks every 5 minutes');
insert into notifications (business_id, branch_id, member_id, type, title, body, data, created_at)
select pg_temp.s('b'), pg_temp.s('br'), pg_temp.s('ma0'), t, 'old', 'old', '{}', now() - a from (values ('staff_new_device', interval '15 days'), ('staff_new_device', interval '13 days'), ('bill_due', interval '15 days')) v(t, a);
do $$ begin execute (select command from cron.job where jobname = 'team-alerts-clean-up'); end $$;
select is((select array_agg(type || ' ' || extract(day from now() - created_at)::int order by type) from notifications where title = 'old' and business_id = pg_temp.s('b')),
  array['bill_due 15', 'staff_new_device 13'], 'these alerts go after 14 days, no other ones');

-- A removed login or a deleted salon leaves nothing behind.
delete from members where id = pg_temp.s('md1');
select is((select count(*)::int from team_alert_prefs where member_id = pg_temp.s('md1')), 0, 'the switches go with the login');
select * from finish();
rollback;
