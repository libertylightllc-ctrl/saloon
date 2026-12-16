-- Staff leave (the owner's Release 2, Part A, 16 Dec 2026; migration 20261216000163). Starter types; a request alerts
-- the owner and the branch's managers (a manager's own, the owner only) and the decision goes back to the person; who
-- sees leave; approved leave keeps the person off booking times (a half day only that half), refuses new bookings and
-- walk-ins, shows "On Leave" and is never absent; a Day Off can be booked anyway; days used and left (Every Day or
-- Working Days Only, from 1 January or the joining date); unpaid and half-paid days lower the base pay at the day rate;
-- approved pay locks a month's leave; the leave report.
begin;
create extension if not exists pgtap with schema extensions;
select set_config('salon.plan_check', 'off', false);
select plan(81);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000001190' || n)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated',
       'authenticated', 'staff-leave-' || n || '@test.local', crypt('pw-12345', gen_salt('bf')), now(), now(), now(),
       '{}', '{}'
from unnest(array['a0', 'b0', 'c1', 'd1', 'd2', 'e1', 'e2', 'e3', 'f1']) n;
create function pg_temp.as_user(p text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', ('00000000-0000-0000-0000-0000001190' || p)::uuid,
    'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function pg_temp.as_admin() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end $$;

-- The owner (a0) with branch A (manager Mona d1, front desk Dina c1, stylists Sami e1 and Rami e2, Karim with no login)
-- and branch B (manager Maya d2, stylist Zed e3); the accountant (f1). Another salon (b0).
select pg_temp.as_user('a0');
select set_config('t.b', (create_business('{"business_name":"Leave Salon","owner_name":"Owner","mode":"gents",
  "vat_mode":"off"}') ->> 'business_id'), false);
select set_config('t.bra', (select id::text from branches where business_id = current_setting('t.b')::uuid), false);
select set_config('t.svc', (select id::text from services where business_id = current_setting('t.b')::uuid
                            and status = 'active' order by price_minor desc limit 1), false);
select pg_temp.as_user('b0');
select create_business('{"business_name":"Another Salon","owner_name":"Other","mode":"gents","vat_mode":"off"}');
select pg_temp.as_admin();
select set_config('t.ma0', (select id::text from members where business_id = current_setting('t.b')::uuid
                            and role = 'owner'), false);
with b as (insert into branches (business_id, name, mode, created_at)
           values (current_setting('t.b')::uuid, 'Branch B', 'gents', clock_timestamp()) returning id)
select set_config('t.brb', id::text, false) from b;

create function pg_temp.member(p_user text, p_role text, p_name text, p_branch text default 't.bra') returns void
language plpgsql as $$
declare v uuid;
begin
  insert into members (business_id, user_id, role, display_name, username)
  values (current_setting('t.b')::uuid, ('00000000-0000-0000-0000-0000001190' || p_user)::uuid, p_role::member_role,
          p_name, lower(p_name) || 'oneonenine') returning id into v;
  perform set_config('t.m' || p_user, v::text, false);
  if p_role <> 'accountant' then
    insert into member_branches (member_id, branch_id) values (v, current_setting(p_branch)::uuid);
    insert into employees (business_id, branch_id, member_id, full_name, role_title, started_on)
    values (current_setting('t.b')::uuid, current_setting(p_branch)::uuid, v, p_name,
            case p_role when 'cashier' then 'cashier' when 'manager' then 'manager' else 'staff' end, '2026-01-01')
    returning id into v;
    perform set_config('t.e' || p_user, v::text, false);
  end if;
end $$;
select pg_temp.member('d1', 'manager', 'Mona'), pg_temp.member('c1', 'cashier', 'Dina'),
       pg_temp.member('e1', 'staff', 'Sami'), pg_temp.member('e2', 'staff', 'Rami'),
       pg_temp.member('d2', 'manager', 'Maya', 't.brb'), pg_temp.member('e3', 'staff', 'Zed', 't.brb'),
       pg_temp.member('f1', 'accountant', 'Books');
with e as (insert into employees (business_id, branch_id, full_name, role_title, started_on, base_salary_minor)
           values (current_setting('t.b')::uuid, current_setting('t.bra')::uuid, 'Karim', 'staff', '2026-01-01', 200000)
           returning id)
select set_config('t.ekarim', id::text, false) from e;
update employees set base_salary_minor = 310000 where id = current_setting('t.ee2')::uuid;

-- Days: base is the 10th of a month 40 to 70 days ahead (a leave there never crosses a year); Sami works 10:00–22:00
-- every day but base + 4 (his Day Off); Rami and Karim have no roster.
select set_config('t.today', business_today(current_setting('t.b')::uuid)::text, false);
select set_config('t.base', (date_trunc('month', current_setting('t.today')::date + 40) + interval '9 days')::date::text,
                  false);
create function pg_temp.d(p_days int) returns date language sql as $$
  select current_setting('t.base')::date + p_days
$$;
insert into rosters (employee_id, business_id, weekday, start_time, end_time)
select current_setting('t.ee1')::uuid, current_setting('t.b')::uuid, w, '10:00', '22:00'
from generate_series(0, 6) w where w <> extract(dow from pg_temp.d(4))::int;
create function pg_temp.type(p_key text) returns uuid language sql as $$
  select id from leave_types where business_id = current_setting('t.b')::uuid and key = p_key
$$;
create function pg_temp.n(p_user text, p_type text, p_entity text) returns int language sql as $$
  select count(*)::int from notifications
  where member_id = current_setting('t.m' || p_user)::uuid and type = p_type
    and entity_id = current_setting(p_entity)::uuid and (expires_at is null or expires_at > now())
$$;
create function pg_temp.slots(p_employee text, p_date date, p_day_off boolean default false) returns int
language sql as $$
  select count(*)::int from available_slots(current_setting('t.bra')::uuid, p_date, 30,
                                            current_setting(p_employee)::uuid, p_day_off) where available
$$;

-- 1. Starter types, for this salon and every salon.
select results_eq($$ select key, name, pay, counts, active from leave_types
                     where business_id = current_setting('t.b')::uuid order by sort $$,
  $$ values ('annual', null::text, 'full', 'every_day', true), ('sick', null, 'full', 'every_day', true),
            ('unpaid', null, 'none', 'every_day', true), ('other', null, 'none', 'every_day', true) $$,
  'a new salon starts with Annual and Sick (full pay), Unpaid and Other (no pay), named in the reader''s language');
select is((select count(*)::int from businesses b where (select count(*) from leave_types t where t.business_id = b.id) <> 4),
  0, 'every salon has the four starters');

-- 2. Sami asks for three days of annual leave.
select pg_temp.as_user('e1');
select set_config('t.l1', request_leave(jsonb_build_object('leave_type_id', pg_temp.type('annual'),
  'start_date', pg_temp.d(0), 'end_date', pg_temp.d(2), 'note', 'Family visit'))::text, false);
select is((select status || ' ' || pay from leaves where id = current_setting('t.l1')::uuid), 'requested full',
  'a request waits, with the type''s pay');
select pg_temp.as_admin();
select is(pg_temp.n('a0', 'leave_requested', 't.l1'), 1, 'the owner is told');
select is(pg_temp.n('d1', 'leave_requested', 't.l1'), 1, 'and the manager of his branch');
select is(pg_temp.n('d2', 'leave_requested', 't.l1'), 0, 'not the manager of another branch');
select is(pg_temp.n('c1', 'leave_requested', 't.l1'), 0, 'not the front desk');

-- 3. Who sees it.
select pg_temp.as_user('e1');
select is((select count(*)::int from leaves where id = current_setting('t.l1')::uuid), 1, 'Sami sees his own');
select pg_temp.as_user('e2');
select is((select count(*)::int from leaves where id = current_setting('t.l1')::uuid), 0, 'Rami does not');
select pg_temp.as_user('c1');
select is((select count(*)::int from leaves where id = current_setting('t.l1')::uuid), 0,
  'nor the front desk (no notes); they see who is away through leave_day');
select pg_temp.as_user('d2');
select is((select count(*)::int from leaves where id = current_setting('t.l1')::uuid), 0, 'nor another branch''s manager');
select pg_temp.as_user('d1');
select is((select count(*)::int from leaves where id = current_setting('t.l1')::uuid), 1, 'his manager does');
select pg_temp.as_user('f1');
select is((select count(*)::int from leaves where id = current_setting('t.l1')::uuid), 1, 'and the accountant (pay)');
select pg_temp.as_user('e2');
select throws_ok(format($$ select * from leave_balances('%s') $$, current_setting('t.ee1')), '42501', 'not_allowed',
  'nobody else''s days used and left');

-- 4. A booking made before the leave is approved, then the decision.
select pg_temp.as_user('a0');
select set_config('t.ap1', create_appointment(jsonb_build_object('kind', 'booking', 'branch_id', current_setting('t.bra'),
  'employee_id', current_setting('t.ee1'), 'service_ids', jsonb_build_array(current_setting('t.svc')),
  'guest_name', 'Noor', 'scheduled_at', (pg_temp.d(1) + time '11:00') at time zone 'Asia/Dubai'))::text, false);
select pg_temp.as_user('e1');
select throws_ok(format($$ select decide_leave('%s', true) $$, current_setting('t.l1')), '42501', 'not_allowed',
  'a stylist decides no leave');
select pg_temp.as_user('d1');
select set_config('t.r1', decide_leave(current_setting('t.l1')::uuid, true)::text, false);
select is((select status from leaves where id = current_setting('t.l1')::uuid), 'approved', 'his manager approves');
select is(current_setting('t.r1')::jsonb -> 'bookings' -> 0 ->> 'appointment_id', current_setting('t.ap1'),
  'the answer lists his booking on those days, to move');
select pg_temp.as_admin();
select is(pg_temp.n('e1', 'leave_approved', 't.l1'), 1, 'Sami is told');
select is(pg_temp.n('a0', 'leave_requested', 't.l1'), 0, 'the request''s alerts end');

-- 5. Booking times and new bookings.
select pg_temp.as_user('c1');
select is(pg_temp.slots('t.ee1', pg_temp.d(1)), 0, 'Sami has no booking times on his leave');
select ok(pg_temp.slots('t.ee2', pg_temp.d(1)) > 0, 'Rami has');
select throws_ok(format($$ select create_appointment(jsonb_build_object('kind', 'booking', 'branch_id', '%s',
    'employee_id', '%s', 'service_ids', jsonb_build_array('%s'), 'guest_name', 'Sara',
    'scheduled_at', '%s')) $$, current_setting('t.bra'), current_setting('t.ee1'), current_setting('t.svc'),
    (pg_temp.d(2) + time '15:00') at time zone 'Asia/Dubai'), '22023', 'on_leave', 'nor can he be booked then');
select results_eq(format($$ select employee_id, leave from leave_day('%s', '%s') $$, current_setting('t.bra'), pg_temp.d(1)),
  format($$ values ('%s'::uuid, 'day') $$, current_setting('t.ee1')), 'the front desk sees who is away that day');
select pg_temp.as_user('d1');
select is((select status from attendance_day(current_setting('t.bra')::uuid, pg_temp.d(1))
           where employee_id = current_setting('t.ee1')::uuid), 'on_leave', 'attendance: On Leave');

-- 6. Karim is off sick today: no walk-in for him; Rami takes walk-ins.
select pg_temp.as_user('a0');
select set_config('t.lk', (add_leave(jsonb_build_object('employee_id', current_setting('t.ekarim'),
  'leave_type_id', pg_temp.type('sick'), 'start_date', current_setting('t.today')))) ->> 'id', false);
select pg_temp.as_user('c1');
select throws_ok(format($$ select create_appointment(jsonb_build_object('kind', 'walk_in', 'branch_id', '%s',
    'employee_id', '%s', 'guest_name', 'Walk In')) $$, current_setting('t.bra'), current_setting('t.ekarim')),
  '22023', 'on_leave', 'no walk-in for someone on leave');
select lives_ok(format($$ select create_appointment(jsonb_build_object('kind', 'walk_in', 'branch_id', '%s',
    'employee_id', '%s', 'guest_name', 'Walk In')) $$, current_setting('t.bra'), current_setting('t.ee2')),
  'a walk-in for someone at work');
select lives_ok(format($$ select create_appointment(jsonb_build_object('kind', 'walk_in', 'branch_id', '%s',
    'guest_name', 'Anyone')) $$, current_setting('t.bra')), 'and one for whoever is free');

-- 7. A past day of leave is not an absence.
select pg_temp.as_user('a0');
select lives_ok(format($$ select add_leave(jsonb_build_object('employee_id', '%s', 'leave_type_id', '%s',
    'start_date', '%s')) $$, current_setting('t.ee1'), pg_temp.type('sick'), current_setting('t.today')::date - 7),
  'leave added for a day gone by');
select is((select status from attendance_day(current_setting('t.bra')::uuid, current_setting('t.today')::date - 7)
           where employee_id = current_setting('t.ee1')::uuid), 'on_leave', 'that day shows On Leave, not Absent');

-- 8. Half days: Sami's shift splits at 16:00; Rami (no roster) at 14:00; a morning and an afternoon make a day.
select lives_ok(format($$ select add_leave(jsonb_build_object('employee_id', '%s', 'leave_type_id', '%s',
    'start_date', '%s', 'half', 'morning')) $$, current_setting('t.ee1'), pg_temp.type('annual'), pg_temp.d(7)),
  'a morning off for Sami');
select pg_temp.as_user('c1');
select is((select min(slot) from available_slots(current_setting('t.bra')::uuid, pg_temp.d(7), 30,
                                                 current_setting('t.ee1')::uuid) where available), '16:00',
  'his first booking time that day is 16:00, the middle of his 10:00–22:00 shift');
select is((select count(*)::int from available_slots(current_setting('t.bra')::uuid, pg_temp.d(7), 30,
                                                     current_setting('t.ee1')::uuid) where available and slot >= '16:00'), 12,
  'and the afternoon is bookable');
select pg_temp.as_user('a0');
select lives_ok(format($$ select add_leave(jsonb_build_object('employee_id', '%s', 'leave_type_id', '%s',
    'start_date', '%s', 'half', 'afternoon')) $$, current_setting('t.ee2'), pg_temp.type('annual'), pg_temp.d(7)),
  'an afternoon off for Rami');
select pg_temp.as_user('c1');
select is((select max(slot) from available_slots(current_setting('t.bra')::uuid, pg_temp.d(7), 30,
                                                 current_setting('t.ee2')::uuid) where available), '13:30',
  'his last booking time is 13:30: with no roster the day splits at 14:00');
select pg_temp.as_user('a0');
select lives_ok(format($$ select add_leave(jsonb_build_object('employee_id', '%s', 'leave_type_id', '%s',
    'start_date', '%s', 'half', 'morning')) $$, current_setting('t.ee2'), pg_temp.type('annual'), pg_temp.d(7)),
  'a morning and an afternoon may share a day');
select is((select leave from leave_day(current_setting('t.bra')::uuid, pg_temp.d(7))
           where employee_id = current_setting('t.ee2')::uuid), 'day', 'and make it a day off');
select throws_ok(format($$ select add_leave(jsonb_build_object('employee_id', '%s', 'leave_type_id', '%s',
    'start_date', '%s')) $$, current_setting('t.ee1'), pg_temp.type('other'), pg_temp.d(1)), '23P01', 'leave_overlaps',
  'no second leave on the same days');

-- 9. A Day Off is booked anyway only after the warning.
select pg_temp.as_user('c1');
select is(pg_temp.slots('t.ee1', pg_temp.d(4)), 0, 'no times on Sami''s Day Off');
select ok(pg_temp.slots('t.ee1', pg_temp.d(4), true) > 0, 'Book Anyway: his Day Off has times');
select is(pg_temp.slots('t.ee1', pg_temp.d(1), true), 0, 'Book Anyway does not reach leave');
select lives_ok(format($$ select create_appointment(jsonb_build_object('kind', 'booking', 'branch_id', '%s',
    'employee_id', '%s', 'service_ids', jsonb_build_array('%s'), 'guest_name', 'Sara',
    'scheduled_at', '%s')) $$, current_setting('t.bra'), current_setting('t.ee1'), current_setting('t.svc'),
    (pg_temp.d(4) + time '11:00') at time zone 'Asia/Dubai'), 'a Day Off booking is saved');

-- 10. A manager's own request goes to the owner; a manager decides no leave of their own.
select pg_temp.as_user('d1');
select set_config('t.l2', request_leave(jsonb_build_object('leave_type_id', pg_temp.type('annual'),
  'start_date', pg_temp.d(10)))::text, false);
select pg_temp.as_admin();
select is((select count(*)::int from notifications where entity_id = current_setting('t.l2')::uuid), 1,
  'a manager''s request alerts one person');
select is(pg_temp.n('a0', 'leave_requested', 't.l2'), 1, 'the owner');
select pg_temp.as_user('d1');
select throws_ok(format($$ select decide_leave('%s', true) $$, current_setting('t.l2')), '42501', 'not_allowed',
  'Mona cannot approve her own');
select pg_temp.as_user('a0');
select lives_ok(format($$ select decide_leave('%s', true) $$, current_setting('t.l2')), 'the owner can');

-- 11. Declined, withdrawn, cancelled, pay changed.
select pg_temp.as_user('e2');
select set_config('t.l3', request_leave(jsonb_build_object('leave_type_id', pg_temp.type('other'),
  'start_date', pg_temp.d(12)))::text, false);
select pg_temp.as_user('d1');
select lives_ok(format($$ select decide_leave('%s', false, null, 'Busy week') $$, current_setting('t.l3')),
  'a request is declined');
select pg_temp.as_admin();
select is(pg_temp.n('e2', 'leave_declined', 't.l3'), 1, 'Rami is told');
select pg_temp.as_user('e2');
select set_config('t.l4', request_leave(jsonb_build_object('leave_type_id', pg_temp.type('other'),
  'start_date', pg_temp.d(12)))::text, false);
select lives_ok(format($$ select cancel_leave('%s') $$, current_setting('t.l4')), 'he withdraws a new request');
select throws_ok(format($$ select cancel_leave('%s') $$, current_setting('t.l1')), '42501', 'not_allowed',
  'nobody else''s leave');
select pg_temp.as_user('e1');
select throws_ok(format($$ select cancel_leave('%s') $$, current_setting('t.l1')), '42501', 'not_allowed',
  'nor his own once approved: his manager cancels it');
select pg_temp.as_user('d1');
select lives_ok(format($$ select cancel_leave('%s', 'Plans changed') $$, current_setting('t.lk')),
  'Mona cancels Karim''s sick day');
select is((select status from leaves where id = current_setting('t.lk')::uuid), 'cancelled', 'kept as cancelled');
select pg_temp.as_admin();
select is((select string_agg(status, ' ' order by created_at) from leaves where status in ('declined', 'cancelled')
           and business_id = current_setting('t.b')::uuid), 'cancelled declined cancelled',
  'nothing is deleted: Karim''s cancelled sick day, Rami''s declined request and his withdrawn one stay');
select pg_temp.as_user('a0');
select lives_ok(format($$ select change_leave_pay('%s', 'half') $$, current_setting('t.l1')), 'pay changed on one leave');
select throws_ok(format($$ select change_leave_pay('%s', 'half') $$, current_setting('t.l1')), '22023', 'nothing_changed',
  'to what it already is: nothing to change');

-- 12. Days per year and days left.
select pg_temp.as_user('d1');
select throws_ok(format($$ select set_leave_allowance('%s', '%s', 30) $$, current_setting('t.ee1'), pg_temp.type('annual')),
  '42501', 'not_allowed', 'only the owner sets days per year');
select pg_temp.as_user('a0');
select lives_ok(format($$ select set_leave_allowance('%s', '%s', 30, 2) $$, current_setting('t.ee1'),
  pg_temp.type('annual')), 'Sami: 30 days of annual leave a year, 2 more this year');
select set_config('t.study', save_leave_type(jsonb_build_object('business_id', current_setting('t.b'), 'name', 'Study',
  'pay', 'full', 'counts', 'working_days'))::text, false);
select lives_ok(format($$ select add_leave(jsonb_build_object('employee_id', '%s', 'leave_type_id', '%s',
    'start_date', '%s', 'end_date', '%s')) $$, current_setting('t.ee1'), current_setting('t.study'), pg_temp.d(3),
    pg_temp.d(5)), 'three days of study leave around his Day Off');
select pg_temp.as_user('e1');
select is((select adjust from leave_balances(current_setting('t.ee1')::uuid) where key = 'annual'), 2.0,
  'the 2 extra days are this leave year''s');
select results_eq(format($$ select allowance, used, remaining - adjust from leave_balances('%s', '%s')
                            where leave_type_id = '%s' $$, current_setting('t.ee1'), pg_temp.d(0), pg_temp.type('annual')),
  $$ values (30.0, 3.5, 26.5) $$,
  'annual in the leave year of his leave: 30 a year, 3.5 days used (3 days and a morning), 26.5 left before any change');
select is((select used from leave_balances(current_setting('t.ee1')::uuid, pg_temp.d(0))
           where leave_type_id = current_setting('t.study')::uuid), 2.0,
  'Working Days Only: his Day Off in the middle is not counted');
select is((select remaining from leave_balances(current_setting('t.ee1')::uuid, pg_temp.d(0))
           where key = 'sick'), null, 'a type with no days per year counts nothing');
select pg_temp.as_admin();
select results_eq($$ select * from leave_year(current_setting('t.ekarim')::uuid, '2026-06-30') $$,
  $$ values ('2026-01-01'::date, '2026-12-31'::date) $$, 'the leave year starts on 1 January');
update employees set started_on = '2025-03-15' where id = current_setting('t.ekarim')::uuid;
update businesses set leave_year_from = 'joining' where id = current_setting('t.b')::uuid;
select results_eq($$ select * from leave_year(current_setting('t.ekarim')::uuid, '2026-03-14') $$,
  $$ values ('2025-03-15'::date, '2026-03-14'::date) $$, 'or on each person''s joining date');
update businesses set leave_year_from = 'january' where id = current_setting('t.b')::uuid;
update employees set started_on = '2026-01-01' where id = current_setting('t.ekarim')::uuid;

-- 13. Pay: Rami, AED 3,100 a month, July (31 days). Two unpaid days, one sick day at half pay, an unpaid morning and three
-- days of annual leave at full pay.
select pg_temp.as_user('a0');
select add_leave(jsonb_build_object('employee_id', current_setting('t.ee2'), 'leave_type_id', pg_temp.type('unpaid'),
  'start_date', '2026-07-10', 'end_date', '2026-07-11'));
select add_leave(jsonb_build_object('employee_id', current_setting('t.ee2'), 'leave_type_id', pg_temp.type('sick'),
  'start_date', '2026-07-20', 'pay', 'half'));
select add_leave(jsonb_build_object('employee_id', current_setting('t.ee2'), 'leave_type_id', pg_temp.type('unpaid'),
  'start_date', '2026-07-25', 'half', 'morning'));
select add_leave(jsonb_build_object('employee_id', current_setting('t.ee2'), 'leave_type_id', pg_temp.type('annual'),
  'start_date', '2026-07-01', 'end_date', '2026-07-03'));
select pg_temp.as_admin();
select results_eq(format($$ select base_minor, leave_minor from payroll_figures('%s', '2026-07') where employee_id = '%s' $$,
                         current_setting('t.b'), current_setting('t.ee2')),
  $$ values (280000::bigint, 30000::bigint) $$,
  '3,100 × (31 − 2 − ½ − ½) ÷ 31 = 2,800.00; leave took 300.00 (annual leave at full pay takes nothing)');
select pg_temp.as_user('a0');
select is((select jsonb_agg(x order by x ->> 'key', x ->> 'pay')
           from jsonb_array_elements(pay_extras(current_setting('t.ee2')::uuid, '2026-07') -> 'leave') x),
  '[{"key": "annual", "pay": "full", "days": 3, "name": null}, {"key": "sick", "pay": "half", "days": 1, "name": null},
    {"key": "unpaid", "pay": "none", "days": 2.5, "name": null}]'::jsonb,
  'the payslip lists the month''s leave by type and pay');
select add_leave(jsonb_build_object('employee_id', current_setting('t.ekarim'), 'leave_type_id', pg_temp.type('unpaid'),
  'start_date', '2026-07-04'));
select pg_temp.as_admin();
select results_eq(format($$ select base_minor, leave_minor from payroll_figures('%s', '2026-07') where employee_id = '%s' $$,
                         current_setting('t.b'), current_setting('t.ekarim')),
  $$ values (193548::bigint, 6452::bigint) $$, 'Karim: 2,000 × 30 ÷ 31 = 1,935.48 (rounded once); leave took 64.52');

-- 14. The work-out keeps it; leave decided after it makes the draft out of date; approved pay locks the month.
select pg_temp.as_user('a0');
select set_config('t.run', generate_payroll(current_setting('t.b')::uuid, '2026-07')::text, false);
select is((select leave_minor from payroll_lines where run_id = current_setting('t.run')::uuid
           and employee_id = current_setting('t.ee2')::uuid), 30000::bigint, 'the payroll line keeps what leave took');
select set_config('t.l5', (add_leave(jsonb_build_object('employee_id', current_setting('t.ee2'),
  'leave_type_id', pg_temp.type('unpaid'), 'start_date', '2026-07-28'))) ->> 'id', false);
select is((payroll_changes(current_setting('t.run')::uuid) ->> 'stale')::boolean, true,
  'leave added after the work-out makes it out of date');
select generate_payroll(current_setting('t.b')::uuid, '2026-07');
select approve_payroll(current_setting('t.run')::uuid);
select throws_ok(format($$ select add_leave(jsonb_build_object('employee_id', '%s', 'leave_type_id', '%s',
    'start_date', '2026-07-29')) $$, current_setting('t.ee2'), pg_temp.type('unpaid')), '22023', 'leave_pay_approved',
  'no leave added in a month whose pay is approved');
select throws_ok(format($$ select cancel_leave('%s') $$, current_setting('t.l5')), '22023', 'leave_pay_approved',
  'nor cancelled');
select throws_ok(format($$ select change_leave_pay('%s', 'full') $$, current_setting('t.l5')), '22023',
  'leave_pay_approved', 'nor its pay changed');

-- 15. The leave report (owner and accountant).
select ok((select count(*) from report_leave(current_setting('t.bra')::uuid, '2026-07')) > 0, 'the owner opens it');
select is((select unpaid_days from report_leave(current_setting('t.bra')::uuid, '2026-07')
           where employee_id = current_setting('t.ee2')::uuid and key = 'unpaid'), 3.5,
  'Rami: three and a half unpaid days in July');
select pg_temp.as_user('d1');
select throws_ok(format($$ select * from report_leave('%s', '2026-07') $$, current_setting('t.bra')), '42501',
  'not_allowed', 'not a manager');

-- 16. Leave types: renamed, switched off, no duplicates; owner only.
select pg_temp.as_user('a0');
select lives_ok(format($$ select save_leave_type(jsonb_build_object('id', '%s', 'name', 'Vacation', 'pay', 'full')) $$,
  pg_temp.type('annual')), 'a starter renamed');
select is((select name from leave_types where id = pg_temp.type('annual')), 'Vacation', 'keeps the name typed');
select throws_ok(format($$ select save_leave_type(jsonb_build_object('business_id', '%s', 'name', 'study')) $$,
  current_setting('t.b')), '23505', 'leave_type_exists', 'no two types with one name');
select lives_ok(format($$ select save_leave_type(jsonb_build_object('id', '%s', 'name', 'Study', 'active', false)) $$,
  current_setting('t.study')), 'a type switched off');
select throws_ok(format($$ select add_leave(jsonb_build_object('employee_id', '%s', 'leave_type_id', '%s',
    'start_date', '%s')) $$, current_setting('t.ee2'), current_setting('t.study'), pg_temp.d(20)), '22023',
  'leave_type_off', 'is not offered');
select pg_temp.as_user('d1');
select throws_ok(format($$ select save_leave_type(jsonb_build_object('business_id', '%s', 'name', 'Hajj')) $$,
  current_setting('t.b')), '42501', 'not_allowed', 'a manager adds no types');

select * from finish();
rollback;
