-- Help A to Z, part 5 (migration 20261222000180): setup checks by role, Getting Started, the chat's checks at the
-- person's own branch, and the Console's help cards for platform owners only.
begin;
create extension if not exists pgtap with schema extensions;
select set_config('salon.plan_check', 'off', false);
select plan(18);
grant execute on function public.branch_today(uuid), public.business_today(uuid), public.unique_business_code(text),
  public.branch_setting(uuid, text, jsonb) to authenticated;

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000001270' || x)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated',
       'authenticated', 'help5-' || x || '@test.local', crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}', '{}'
from unnest(array['a0', 'a1', 'a2', 'b0', 'c0']) x;
create function pg_temp.u(p text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000001270' || p)::uuid $$;
create function pg_temp.as_user(p text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', pg_temp.u(p), 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function pg_temp.as_service() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  perform set_config('role', 'service_role', true);
end $$;
create function pg_temp.as_admin() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end $$;

-- Two salons: A (owner a0, front desk a1, manager a2) and B (owner b0). c0 is a platform owner.
select pg_temp.as_user('a0');
select set_config('t.b', (create_business('{"business_name":"Help Five Salon","owner_name":"Owner","mode":"ladies","vat_mode":"off"}') ->> 'business_id'), false);
select set_config('t.br', (select id::text from branches where business_id = current_setting('t.b')::uuid), false);
select pg_temp.as_user('b0');
select set_config('t.b2', (create_business('{"business_name":"Other Help Salon","owner_name":"Owner","mode":"gents","vat_mode":"off"}') ->> 'business_id'), false);
select set_config('t.br2', (select id::text from branches where business_id = current_setting('t.b2')::uuid), false);

select pg_temp.as_admin();
create function pg_temp.member(p_user text, p_role text, p_branch boolean) returns uuid language plpgsql as $$
declare v uuid;
begin
  insert into members (business_id, user_id, role, display_name, username)
  values (current_setting('t.b')::uuid, pg_temp.u(p_user), p_role::member_role, 'Person ' || p_user,
          'helpfive' || p_user) returning id into v;
  if p_branch then
    insert into member_branches (member_id, branch_id) values (v, current_setting('t.br')::uuid);
  end if;
  return v;
end $$;
select set_config('t.m1', pg_temp.member('a1', 'cashier', true)::text, false);
select set_config('t.m2', pg_temp.member('a2', 'manager', false)::text, false);
delete from platform_admins;
insert into platform_admins (user_id) values (pg_temp.u('c0'));

-- 1. Every id returned is one of the 17 checks (only setup, never customers).
select pg_temp.as_user('a0');
select is((select count(*)::int from unnest(help_setup_checks(current_setting('t.br')::uuid)) c
           where c not in ('services_none', 'service_no_price', 'staff_none', 'staff_no_branch', 'staff_no_login',
                           'hours_missing', 'booking_off', 'tax_unconfirmed', 'receipt_details', 'opening_cash',
                           'google_review_missing', 'loyalty_off', 'package_no_branch', 'membership_no_branch',
                           'nothing_on_sale', 'plan_inactive', 'no_closing_yesterday')), 0,
          'checks are only the 17 setup ids');
select ok('booking_off' = any(help_setup_checks(current_setting('t.br')::uuid)), 'a new salon: booking page is off');

-- 2. A manager login with no branch is flagged for the owner; giving it the branch clears it.
select ok('staff_no_branch' = any(help_setup_checks(current_setting('t.br')::uuid)), 'a login with no branch is flagged');
select pg_temp.as_admin();
insert into member_branches (member_id, branch_id) values (current_setting('t.m2')::uuid, current_setting('t.br')::uuid);
select pg_temp.as_user('a0');
select ok(not ('staff_no_branch' = any(help_setup_checks(current_setting('t.br')::uuid))), 'with a branch it is not');

-- 3. Staff without a login count for Getting Started (owner, 21 Dec) and show the no-login check.
select pg_temp.as_admin();
delete from employees where branch_id = current_setting('t.br')::uuid and member_id is not null
  and member_id <> (select id from members where user_id = pg_temp.u('a0'));
insert into employees (business_id, branch_id, full_name, role_title)
values (current_setting('t.b')::uuid, current_setting('t.br')::uuid, 'Barber One', 'stylist');
select pg_temp.as_user('a0');
select is((help_getting_started(current_setting('t.br')::uuid) ->> 'staff')::boolean, true,
          'staff without a login count as the staff step');
select ok('staff_no_login' = any(help_setup_checks(current_setting('t.br')::uuid)), 'and show the no-login check');
select is((select count(*)::int from jsonb_object_keys(help_getting_started(current_setting('t.br')::uuid))), 13,
          'Getting Started gives 11 steps and 2 later ones');

-- 4. Switching the booking page on clears the check and ticks the step.
select pg_temp.as_admin();
update branches set settings = coalesce(settings, '{}') || '{"online_booking": true}' where id = current_setting('t.br')::uuid;
select pg_temp.as_user('a0');
select ok(not ('booking_off' = any(help_setup_checks(current_setting('t.br')::uuid))), 'booking on: no check');
select is((help_getting_started(current_setting('t.br')::uuid) ->> 'booking')::boolean, true, 'booking step done');

-- 5. Roles: front desk sees at most the closing check; only the owner opens Getting Started.
select pg_temp.as_user('a1');
select is((select count(*)::int from unnest(help_setup_checks(current_setting('t.br')::uuid)) c
           where c <> 'no_closing_yesterday'), 0, 'front desk sees only the closing check');
select throws_ok($$ select help_getting_started(current_setting('t.br')::uuid) $$, '42501', null,
                 'front desk cannot open Getting Started');
select throws_ok($$ select help_setup_checks(current_setting('t.br2')::uuid) $$, '42501', null,
                 'nobody reads another salon''s checks');
select throws_ok($$ select help_setup_checks_for(current_setting('t.br')::uuid, 'owner') $$, '42501', null,
                 'the role-taking version is for the help service only');

-- 6. The chat: the branch in the chat's context is used only when the person can open it.
select pg_temp.as_user('a0');
select support_send(jsonb_build_object('body', 'How do I turn on online booking?',
                    'context', jsonb_build_object('language', 'en', 'branch', current_setting('t.br'))));
select pg_temp.as_admin();
select set_config('t.th', (select id::text from support_threads where business_id = current_setting('t.b')::uuid), false);
select is((select context ->> 'branch' from support_threads where id = current_setting('t.th')::uuid),
          current_setting('t.br'), 'the chat keeps the branch');
select pg_temp.as_service();
select is(help_setup_checks_chat(current_setting('t.th')::uuid),
          help_setup_checks_for(current_setting('t.br')::uuid, 'owner'), 'the chat gets the owner''s checks');
select pg_temp.as_admin();
update support_threads set context = context || jsonb_build_object('branch', current_setting('t.br2'))
where id = current_setting('t.th')::uuid;
select pg_temp.as_service();
select is(help_setup_checks_chat(current_setting('t.th')::uuid), '{}'::text[], 'another salon''s branch is ignored');

-- 7. The Console's help cards: platform owners only; test salons left out.
select pg_temp.as_admin();
insert into help_misses (business_id, question, language, role, source)
values (current_setting('t.b')::uuid, 'how do I print a price list', 'en', 'owner', 'search');
insert into help_feature_requests (business_id, feature, country_code) values (current_setting('t.b')::uuid, 'sms_reminders', 'AE');
select pg_temp.as_user('a0');
select throws_ok($$ select admin_help_stats(30) $$, '42501', null, 'a salon cannot read the Console cards');
select pg_temp.as_user('c0');
select ok(admin_help_stats(30) -> 'misses' @> '[{"question": "how do I print a price list"}]'
          and admin_help_stats(30) -> 'asks' @> '[{"feature": "sms_reminders", "country": "AE", "salons": 1}]',
          'the Console sees questions with no article and feature asks by country');

select * from finish();
rollback;
