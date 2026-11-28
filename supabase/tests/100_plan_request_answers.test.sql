-- Platform console, Part C (owner's brief, 24 Nov 2026; migration 126): C4 a plan request answered from the salon's
-- card — "Offer pilot / free time" and "Decline" (with a message) answer it as a payment does; the owner is told of
-- each answer from the console (a notice and an email, in their language; a card payment is not told again); every
-- answer is in Changes and the salon's history. Platform owners only.
begin;
create extension if not exists pgtap with schema extensions;
select set_config('salon.plan_check', 'off', false);
select plan(31);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000000100' || x)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated',
       'authenticated', 'answers-' || x || '@test.local', crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}', '{}'
from unnest(array['a0', 'b1', 'b2', 'b3']) x;
create function pg_temp.u(p text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000100' || p)::uuid $$;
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
create function pg_temp.salon(p_user text, p_name text) returns uuid language plpgsql as $$
declare v uuid;
begin
  perform pg_temp.as_user(p_user);
  v := (create_business(json_build_object('business_name', p_name, 'owner_name', 'Owner ' || p_user, 'mode', 'gents', 'vat_mode', 'off')::jsonb) ->> 'business_id')::uuid;
  perform pg_temp.as_admin();
  return v;
end $$;
create function pg_temp.ask(p_user text, p_business text, p_months int) returns void language plpgsql as $$
begin
  perform pg_temp.as_user(p_user);
  perform request_plan(current_setting('t.' || p_business)::uuid, p_months, null);
  perform pg_temp.as_admin();
end $$;
-- Rows another test left behind are set aside: only these salons' are counted.
create function pg_temp.notices(p text, p_type text) returns setof notifications language sql as $$
  select n.* from notifications n where n.business_id = current_setting('t.' || p)::uuid and n.type = p_type
$$;
create function pg_temp.emails(p text, p_kind text) returns setof owner_emails language sql as $$
  select o.* from owner_emails o where o.business_id = current_setting('t.' || p)::uuid and o.kind = p_kind
$$;
delete from platform_admins;
insert into platform_admins (user_id) values (pg_temp.u('a0'));
update platform_settings set billing_enabled = true;
update owner_emails set claimed_at = now() where claimed_at is null;

-- b1 Palm Salon (uses the app in Arabic) asks for 6 months; b2 Cedar Cuts asks for 1; b3 Blue Comb asks nothing.
select set_config('t.b1', pg_temp.salon('b1', 'Palm Salon')::text, false);
select set_config('t.b2', pg_temp.salon('b2', 'Cedar Cuts')::text, false);
select set_config('t.b3', pg_temp.salon('b3', 'Blue Comb')::text, false);
insert into member_seen (member_id, business_id, last_seen_at, language)
select id, business_id, now(), 'ar' from members where user_id = pg_temp.u('b1');
select pg_temp.ask('b1', 'b1', 6);
select pg_temp.ask('b2', 'b2', 1);

-- Only platform owners; a request must be waiting; a decline needs a message.
select pg_temp.as_user('b1');
select throws_ok($$ select admin_answer_request(current_setting('t.b1')::uuid, 'decline', 'Not now') $$, '42501', 'not_allowed',
                 'a salon owner cannot answer a request');
select pg_temp.as_user('a0');
select throws_ok($$ select admin_answer_request(current_setting('t.b3')::uuid, 'decline', 'Not now') $$, '22023', 'no_request',
                 'nothing to answer when no request waits');
select throws_ok($$ select admin_answer_request(current_setting('t.b1')::uuid, 'decline', ' ') $$, '22023', 'reason_required',
                 'a decline says why');
select throws_ok($$ select admin_answer_request(current_setting('t.b1')::uuid, 'maybe', 'Hmm') $$, '22023', 'invalid_setting',
                 'only offer or decline');
select throws_ok($$ select admin_answer_request(current_setting('t.b2')::uuid, 'offer', null, '{"action": "end_now"}') $$, '22023',
                 'invalid_setting', 'an offer is a pilot or more free time');

-- Decline: the request is answered, the owner is told in Arabic, and they may ask again.
select lives_ok($$ select admin_answer_request(current_setting('t.b1')::uuid, 'decline', 'We cannot take 6 months by card yet') $$,
                'a request is declined with a message');
select pg_temp.as_admin();
select is((select note from plan_events where business_id = current_setting('t.b1')::uuid and kind = 'decline'),
          'We cannot take 6 months by card yet', 'the decline is a plan event with its message');
select is((select count(*)::int from public.waiting_request(current_setting('t.b1')::uuid)), 0, 'the request no longer waits');
select pg_temp.as_user('b1');
select is(plan_status(current_setting('t.b1')::uuid) -> 'requested_at', 'null'::jsonb, 'the owner''s plan page has no request waiting');
select pg_temp.as_user('a0');
select is((select request_times from admin_salon_extras() where business_id = current_setting('t.b1')::uuid), 0,
          'nor the console''s list');
select pg_temp.as_admin();
select is((select data ->> 'message' from pg_temp.notices('b1', 'plan_declined')), 'We cannot take 6 months by card yet',
          'the owner has a notice with the message');
select is((select (language, data ->> 'message') from pg_temp.emails('b1', 'plan_declined')),
          ('ar'::text, 'We cannot take 6 months by card yet'::text), 'and an email waiting, in Arabic');
select is((select (before ->> 'months', after ->> 'message') from platform_audit
           where action = 'plan_request:decline' and business_id = current_setting('t.b1')::uuid and actor = pg_temp.u('a0')),
          ('6'::text, 'We cannot take 6 months by card yet'::text), 'Changes: the request (6 months) and the answer');
select is((select count(*)::int from audit_log where business_id = current_setting('t.b1')::uuid and entity_type = 'plan_request'
           and summary like 'Plan request declined by the platform owner:%'), 1, 'and the salon''s history');
select lives_ok($$ select pg_temp.ask('b1', 'b1', 1) $$, 'after a decline the owner can ask again');

-- Offer a pilot of 30 days: the salon is on a pilot, the request answered, the owner told.
select pg_temp.as_user('a0');
select lives_ok($$ select admin_answer_request(current_setting('t.b2')::uuid, 'offer', 'Try it with us', '{"action": "pilot", "days": 30}') $$,
                'a pilot is offered');
select pg_temp.as_admin();
select is((select (access_type, free_until) from subscriptions where business_id = current_setting('t.b2')::uuid),
          ('pilot'::text, public.business_today(current_setting('t.b2')::uuid) + 30), 'the salon is on a 30-day pilot');
select is((select paid_until from plan_events where business_id = current_setting('t.b2')::uuid and kind = 'offer'),
          public.business_today(current_setting('t.b2')::uuid) + 30, 'the offer has the pilot''s end');
select is((select count(*)::int from public.waiting_request(current_setting('t.b2')::uuid)), 0, 'the request is answered');
select is((select (data ->> 'pilot', data ->> 'message') from pg_temp.notices('b2', 'plan_offer')),
          ('true'::text, 'Try it with us'::text), 'the owner has a notice: a pilot, with the message');
select is((select count(*)::int from pg_temp.emails('b2', 'plan_offer')), 1, 'and an email');
select is((select after ->> 'pilot' from platform_audit where action = 'plan_request:offer' and business_id = current_setting('t.b2')::uuid),
          'true', 'Changes: a pilot offered');

-- Switch on plan: a payment the console records tells the owner; a card payment (no platform owner) does not.
select pg_temp.as_user('a0');
select lives_ok($$ select admin_activate(current_setting('t.b1')::uuid, 1, 5000, 'Bank transfer') $$, 'the console records a payment');
select pg_temp.as_admin();
select is((select data ->> 'months' from pg_temp.notices('b1', 'plan_activated')), '1', 'the owner has a notice: the plan is on');
select is((select count(*)::int from pg_temp.emails('b1', 'plan_activated')), 1, 'and an email');
insert into plan_events (business_id, kind, months, amount_minor, currency, paid_until, note)
values (current_setting('t.b3')::uuid, 'activate', 1, 5000, 'AED', current_date + 30, 'Card payment (Creem) test');
select is((select count(*)::int from pg_temp.notices('b3', 'plan_activated')), 0, 'a card payment is not told again');

-- plan-alert takes each email once, with the owner's email and the salon; one that failed goes back.
set local role service_role;
create temp table claimed on commit drop as select * from claim_owner_emails();
reset role;
select is((select (salon, email) from claimed where kind = 'plan_offer'),
          ('Cedar Cuts'::text, 'answers-b2@test.local'::text), 'plan-alert has the salon and the owner''s email');
set local role service_role;
select is((select count(*)::int from claim_owner_emails()), 0, 'each email is taken once');
select unclaim_owner_email((select id from claimed where kind = 'plan_offer'));
select is((select count(*)::int from claim_owner_emails()), 1, 'one that failed is taken again');
reset role;

-- Nobody signed in reads or takes the emails.
select pg_temp.as_user('b1');
select throws_ok($$ select * from owner_emails $$, '42501', null, 'an owner cannot read the emails table');
select throws_ok($$ select * from claim_owner_emails() $$, '42501', null, 'nor take the emails');

select * from finish();
rollback;
