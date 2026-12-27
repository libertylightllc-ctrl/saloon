-- Owner Console fixes (migration 20261231000230): one price rule for the Console and the app, Last Active, a disputed card
-- payment, no history line without a change, plain words instead of codes, and refused card requests.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000000157' || lpad(n::text, 2, '0'))::uuid, '00000000-0000-0000-0000-000000000000',
       'authenticated', 'authenticated', 'fix157-' || n || '@test.local', crypt('pw-12345', gen_salt('bf')), now(), now() - interval '90 days', now(), '{}', '{}'
from generate_series(1, 20) n;
create function pg_temp.u(p int) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000157' || lpad(p::text, 2, '0'))::uuid $$;
create function pg_temp.as_user(p int) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', pg_temp.u(p), 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function pg_temp.as_admin() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end $$;
create function pg_temp.s(p text) returns uuid language sql as $$ select nullif(current_setting('t.' || p, true), '')::uuid $$;
create sequence pg_temp.person start 100;
create function pg_temp.people(p_key text, p_people int) returns void language plpgsql as $$
declare v uuid;
begin
  while (select count(*) from members where business_id = pg_temp.s(p_key) and active) < p_people loop
    v := ('00000000-0000-0000-0157-' || lpad(nextval('pg_temp.person')::text, 12, '0'))::uuid;
    insert into auth.users (id, instance_id, aud, role, email, created_at, updated_at)
    values (v, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', v || '@test.local', now() - interval '90 days', now());
    insert into members (business_id, user_id, role, display_name, default_branch_id)
    values (pg_temp.s(p_key), v, 'staff', 'Person', (select id from branches where business_id = pg_temp.s(p_key) order by created_at limit 1));
  end loop;
end $$;
create function pg_temp.salon(p_key text, p_owner int, p_country text, p_people int) returns void language plpgsql as $$
declare v jsonb;
begin
  perform pg_temp.as_user(p_owner);
  v := create_business(jsonb_build_object('business_name', 'Fix Salon ' || p_key, 'owner_name', 'Owner ' || p_key, 'mode', 'gents',
    'country_code', p_country, 'currency', case p_country when 'IN' then 'INR' when 'AE' then 'AED' else 'USD' end, 'timezone', 'Asia/Dubai'));
  perform pg_temp.as_admin();
  perform set_config('t.' || p_key, v ->> 'business_id', false);
  perform pg_temp.people(p_key, p_people);
end $$;
delete from platform_admins;
insert into platform_admins (user_id) values (pg_temp.u(20));
update platform_settings set billing_enabled = true, new_plans_on = true;

-- ── 1. Prices ───────────────────────────────────────────────────────────────────────────────────────────────────────
select pg_temp.salon('small', 1, 'AE', 2);
select pg_temp.salon('seven', 2, 'AE', 7);
select pg_temp.salon('nine', 3, 'IN', 9);
select pg_temp.salon('ten', 4, 'IN', 10);
create function pg_temp.price(p text) returns text language sql as $$ select first_plan(pg_temp.s(p)) || ' ' || plan_monthly(pg_temp.s(p)) $$;
select is(pg_temp.price('small'), 'starter 999', 'two people, no plan yet: Starter, 9.99 a month');
select is(pg_temp.price('seven'), 'starter 1597', 'seven people: Starter with two more people, 15.97');
select is(pg_temp.price('nine'), 'starter 1395', 'a lower-price country, nine people: Starter');
select is(pg_temp.price('ten'), 'team 1399', 'ten people there: Team costs less than Starter');
select pg_temp.as_user(20);
select is((select array_agg(s.monthly_minor || ' ' || s.plan_currency order by s.monthly_minor) from admin_salons() s
           where s.business_id in (pg_temp.s('small'), pg_temp.s('seven'), pg_temp.s('nine'), pg_temp.s('ten'))),
  array['999 USD', '1395 USD', '1399 USD', '1597 USD'], 'the Console''s list shows the same');
select pg_temp.as_admin();
select is((select array_agg(plan_offers_for(b.id) ->> 'first_plan' order by b.created_at, b.name) from businesses b where b.id in (pg_temp.s('seven'), pg_temp.s('ten'))),
  (select array_agg(first_plan(b.id) order by b.created_at, b.name) from businesses b where b.id in (pg_temp.s('seven'), pg_temp.s('ten'))), 'and Plan & Billing opens on it');
-- A plan already chosen stays, also in free time.
update subscriptions set plan = 'advanced', paid_until = business_today(business_id) + 10 where business_id = pg_temp.s('small');
select is(pg_temp.price('small'), 'advanced 1999', 'the plan it has');
update subscriptions set next_plan = 'starter', next_from = business_today(business_id) + 11 where business_id = pg_temp.s('small');
select is(pg_temp.price('small'), 'advanced 1999', 'another one from later: still the one it has');
update subscriptions set next_from = business_today(business_id) where business_id = pg_temp.s('small');
select is(pg_temp.price('small'), 'starter 999', 'from that day the next one');
update subscriptions set plan = 'existing', next_plan = null, next_from = null where business_id = pg_temp.s('small');
select is(first_plan(pg_temp.s('small')), 'existing', 'a salon on its old price keeps it');
update subscriptions set paid_until = business_today(business_id) - 31 where business_id = pg_temp.s('small');
select is(first_plan(pg_temp.s('small')), 'starter', 'until its old price has ended');
select pg_temp.as_user(1);
select throws_ok(format($$ select first_plan(%L) $$, pg_temp.s('ten')), '42501', null, 'a salon cannot ask about another one');
select pg_temp.as_admin();

-- ── 2. Sign-ins and Last Active ─────────────────────────────────────────────────────────────────────────────────────
create function pg_temp.signins(p int) returns int language sql as $$
  select count(*)::int from access_history h join members m on m.id = h.member_id where m.user_id = pg_temp.u(p) and h.event = 'sign_in' $$;
update auth.users set last_sign_in_at = now() - interval '2 hours' where id = pg_temp.u(2);
insert into access_history (business_id, member_id, event, device, created_at)
select m.business_id, m.id, 'sign_in', 'web', now() - interval '3 days' from members m where m.user_id = pg_temp.u(2);
select pg_temp.as_user(2);
select log_access('sign_in', 'web');
select pg_temp.as_admin();
select is(pg_temp.signins(2), 2, 'a real sign-in, newer than the last one written: written');
select pg_temp.as_user(2);
select log_access('sign_in', 'web');
select log_access('sign_out', 'web');
select pg_temp.as_admin();
select is(pg_temp.signins(2), 2, 'the app opened again: no sign-in');
select is((select count(*)::int from access_history h join members m on m.id = h.member_id where m.user_id = pg_temp.u(2) and h.event = 'sign_out'), 1, 'a sign-out is always written');
update access_history set created_at = now() - interval '1 hour' where event = 'sign_in' and member_id = (select id from members where user_id = pg_temp.u(2));
update auth.users set last_sign_in_at = now() - interval '1 minute' where id = pg_temp.u(2);
select pg_temp.as_user(2);
select log_access('sign_in', 'web');
select pg_temp.as_admin();
select is(pg_temp.signins(2), 3, 'the next real sign-in is written again');

create function pg_temp.active(p text) returns timestamptz language sql as $$ select last_active from admin_salons() where business_id = pg_temp.s(p) $$;
update auth.users set last_sign_in_at = now() - interval '9 days' where id = pg_temp.u(3);
select pg_temp.as_user(20);
select is(pg_temp.active('nine'), now() - interval '9 days', 'a sign-in and never opened since: the sign-in');
select pg_temp.as_admin();
insert into member_seen (member_id, business_id, last_seen_at) select id, business_id, now() - interval '3 hours' from members where user_id = pg_temp.u(3)
on conflict (member_id) do update set last_seen_at = excluded.last_seen_at;
select pg_temp.as_user(20);
select is(pg_temp.active('nine'), now() - interval '3 hours', 'opened since: that');
select is((select array[a.last_sign_in_at, a.last_active] from admin_accounts() a where a.user_id = pg_temp.u(3)),
  array[now() - interval '9 days', now() - interval '3 hours'], 'the account has both');
select is((select a.last_active from admin_accounts() a where a.user_id = pg_temp.u(20)), null, 'an account with neither has none');
select pg_temp.as_admin();
-- Lines the system wrote by itself are not use.
insert into audit_log (business_id, actor_member_id, action, entity_type, summary, created_at)
values (pg_temp.s('nine'), null, 'update', 'package', 'Package expired', now() + interval '1 minute');
update audit_log set created_at = now() - interval '9 days' where business_id = pg_temp.s('nine') and actor_member_id is not null;
select is(salon_last_active(pg_temp.s('nine')), now() - interval '3 hours', 'a line without a person does not count as use');
-- Accounts active this week.
select pg_temp.as_user(20);
create temp table o1 on commit drop as select admin_overview() as v;
select pg_temp.as_admin();
update member_seen set last_seen_at = now() - interval '8 days' where business_id = pg_temp.s('nine');
select pg_temp.as_user(20);
select is((select (v ->> 'signed_in_7d')::int from o1) - (admin_overview() ->> 'signed_in_7d')::int, 1, 'an opened app counts in this week''s accounts');
select pg_temp.as_admin();

-- ── 3. A disputed card payment ──────────────────────────────────────────────────────────────────────────────────────
update subscriptions set access_type = 'paid', free_until = null, paid_until = business_today(business_id) + 60, grace_until = business_today(business_id) + 7,
  plan = 'starter' where business_id = pg_temp.s('seven');
create function pg_temp.today() returns date language sql as $$ select (now() at time zone 'Asia/Dubai')::date $$;
insert into plan_events (business_id, kind, months, amount_minor, currency, paid_until, created_at)
values (pg_temp.s('seven'), 'activate', 3, 4791, 'USD', pg_temp.today() + 60, now() - interval '30 days');
select is((select concat_ws(' ', salon_status(null, access_type, free_until, least(paid_until, grace_until), pg_temp.today()), plan_active(business_id))
           from subscriptions where business_id = pg_temp.s('seven')), 'paid t', 'in the 7 days: paid, and the salon works');
select pg_temp.as_user(20);
select is((select array[status, active::text] from admin_salons() where business_id = pg_temp.s('seven')), array['paid', 'true'], 'the list agrees');
select is((select grace_until - pg_temp.today() from admin_salon_extras() where business_id = pg_temp.s('seven')), 7, 'and says until when');
create temp table rv0 on commit drop as select (admin_revenue() ->> 'paying')::int as n;
select pg_temp.as_admin();
update subscriptions set grace_until = business_today(business_id) - 1 where business_id = pg_temp.s('seven');
select is(plan_active(pg_temp.s('seven')), false, 'after them the salon has no access');
select pg_temp.as_user(20);
select is((select array[status, active::text, (ended_on - pg_temp.today())::text] from admin_salons() where business_id = pg_temp.s('seven')),
  array['ended', 'false', '-1'], 'and the list no longer calls it paid');
create temp table rv on commit drop as select admin_revenue() as v;
select is((select array[c ->> 'status', c ->> 'stopped_on'] from rv, jsonb_array_elements(v -> 'churn') c where c ->> 'business_id' = pg_temp.s('seven')::text),
  array['ended', pg_temp.today()::text], 'and the Overview counts it as stopped');
select is((select (v ->> 'paying')::int - n from rv, rv0), -1, 'one paying salon fewer');
select pg_temp.as_admin();
update subscriptions set grace_until = null where business_id = pg_temp.s('seven');

-- ── 4. The Console's history ────────────────────────────────────────────────────────────────────────────────────────
create function pg_temp.lines() returns text language sql as $$
  select (select count(*) from platform_audit where business_id = pg_temp.s('ten')) || ' ' || (select count(*) from plan_events where business_id = pg_temp.s('ten') and kind = 'access') $$;
create function pg_temp.chg(p jsonb) returns void language plpgsql as $$
begin
  perform pg_temp.as_user(20);
  perform admin_set_access(pg_temp.s('ten'), p);
  perform pg_temp.as_admin();
end $$;
select pg_temp.chg(jsonb_build_object('action', 'set_end', 'until', pg_temp.today() + 40));
select is(pg_temp.lines(), '1 1', 'a new end date: one line in Changes, one in Plans');
select pg_temp.chg(jsonb_build_object('action', 'set_end', 'until', pg_temp.today() + 40));
select pg_temp.chg('{"action": "note", "note": "  "}');
select is(pg_temp.lines(), '1 1', 'the same date and an empty note again: none');
select pg_temp.chg('{"action": "note", "note": "Called"}');
select is(pg_temp.lines(), '2 1', 'a note: a line in Changes only');
select pg_temp.chg('{"action": "end_now"}');
select pg_temp.chg('{"action": "end_now"}');
select pg_temp.chg('{"action": "comp"}');
select is(pg_temp.lines(), '4 3', 'ended twice is ended once; then free for good');
select is((select access_type from subscriptions where business_id = pg_temp.s('ten')), 'comp', 'and the change itself is made');
insert into plan_events (business_id, kind, paid_until, note) values (pg_temp.s('ten'), 'access', '2026-12-27', 'Billing switched on: 14 days'' notice, free until 2026-12-27');
select pg_temp.as_user(20);
select is((select array_agg(summary order by summary) from admin_activity(pg_temp.s('ten'), 100, 'plan')),
  (select array_agg(x order by x) from unnest(array[
    'Access: end date changed (free period), free until ' || to_char(pg_temp.today() + 40, 'FMDD Mon YYYY'),
    'Access: ended now (free period), free until ' || to_char(pg_temp.today() - 1, 'FMDD Mon YYYY'),
    'Access: free for good',
    'Access: Billing switched on: 14 days'' notice, free until 27 Dec 2026']) x), 'Activity says it in plain words, old lines too');

-- Deleted users.
select pg_temp.as_admin();
update auth.users set email = 'XDnlKU1syEOz22LQEhn5VVrI2oRwUDL96DmVSQrNeRw', raw_user_meta_data = '{}', deleted_at = now() where id = pg_temp.u(15);
insert into plan_events (business_id, kind, note, created_by) values (pg_temp.s('nine'), 'end', 'by someone gone', pg_temp.u(15));
insert into platform_audit (actor, action, business_id, before, after) values (pg_temp.u(15), 'access:comp', pg_temp.s('nine'), null, '{}');
select pg_temp.as_user(20);
select is((select array_agg(distinct actor) from admin_activity(null, 1000, 'signup') where actor like 'Deleted%' or actor like 'XDnl%'), array['Deleted user'], 'Sign-ups: a deleted user, no code');
select is((select by_name from admin_plan_events(1000) where note = 'by someone gone'), 'Deleted user', 'Plans too');
select ok(not exists (select 1 from admin_platform_audit(1000) a where to_jsonb(a)::text like '%XDnl%'), 'and Changes');
select pg_temp.as_admin();

-- ── 5. Refused card requests ────────────────────────────────────────────────────────────────────────────────────────
delete from health_log;
create function pg_temp.log(p_ok boolean, p_detail text, p_refused text default null, p_source text default null) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  perform set_config('role', 'service_role', true);
  perform log_health('card_webhook', p_ok, p_detail, p_refused, p_source);
  perform pg_temp.as_admin();
end $$;
select pg_temp.log(true, 'checkout.completed (live)');
select pg_temp.log(false, 'Refused: no signature', 'no_signature', E'curl/8.7.1\nx · says live') from generate_series(1, 1000);
select is((select array[count(*), sum(times)]::int[] from health_log where refused = 'no_signature'), array[20, 1000], 'a flood keeps 20 lines an hour, and the count');
select is((select distinct source from health_log where refused = 'no_signature'), 'curl/8.7.1 x · says live', 'what called, on one line');
select pg_temp.log(false, 'checkout.completed (live): the database was away');
select is((select count(*)::int from health_log where refused is null), 2, 'and does not keep a real failure out');
select pg_temp.as_user(20);
create temp table h on commit drop as select admin_health() -> 'card_webhook' as v;
select is((select concat_ws(' ', v ->> 'ok_24h', v ->> 'fails_24h', v ->> 'refused_24h') from h), '1 1 1000', 'counted by themselves');
select is((select v ->> 'last_fail' from h), 'checkout.completed (live): the database was away', 'the last failure is the real one');
select is((select v ->> 'last_ok' from h), 'checkout.completed (live)', 'and what the last good one was');
select pg_temp.as_admin();
delete from health_log where refused is null and not ok;
select pg_temp.as_user(20);
select is((select admin_health() -> 'card_webhook' ->> 'last_fail_at'), null, 'without a signature alone: no failure at all');
select is((select count(*)::int from admin_activity(null, 1000, 'error') where summary =
  'Refused a card request without a signature, so not from Creem (safe) · curl/8.7.1 x · says live'), 19, 'Activity says who called');
select is((select count(*)::int from admin_activity(null, 1000, 'error') where summary like '%· says live · 981 times'), 1, 'and how often');
select pg_temp.as_admin();
select pg_temp.log(false, 'Refused: the signature did not match', 'wrong_signature', 'Creem · says live');
select pg_temp.as_user(20);
select is((select admin_health() -> 'card_webhook' ->> 'last_fail'), 'Refused: the signature did not match · Creem · says live', 'a wrong signature stays a failure, with its source');
select is((select count(*)::int from admin_activity(null, 1000, 'error') where summary = 'Error: card payments · Refused: the signature did not match · Creem · says live'), 1, 'and an error in Activity');
select pg_temp.as_admin();
-- One that says live without a signature is written the same way: a problem, not "refused, safe".
-- (The line before is moved back: all of a test has the same time.)
update health_log set created_at = now() - interval '1 minute' where refused = 'wrong_signature';
select pg_temp.log(false, 'Refused: it says live but has no signature', 'wrong_signature', 'curl/8.7.1 · says live');
select pg_temp.as_user(20);
select is((select concat_ws(' ', v ->> 'fails_24h', v ->> 'last_fail') from (select admin_health() -> 'card_webhook' as v) x),
  '2 Refused: it says live but has no signature · curl/8.7.1 · says live', 'live without a signature: a problem in System health');
select pg_temp.as_admin();
-- The card function as it is today sends three values. It works until it is updated.
set local role service_role;
select lives_ok($$ select log_health(p_kind => 'card_webhook', p_ok => false, p_detail => 'Refused: the signature did not match') $$, 'the card function from before still writes');
reset role;
select throws_ok($$ insert into health_log (kind, ok, refused) values ('card_webhook', false, 'other') $$, '23514', null, 'no other reason');

select * from finish();
rollback;
