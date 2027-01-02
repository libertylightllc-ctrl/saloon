-- Platform console, Part C (owner's brief; migration 128): C7 people who signed up but never set up a salon. Listed
-- for platform owners only; a setup reminder in their language at most once a day; "Delete account" with a reason, a
-- warning email first and the deleting 30 days after it was sent (the brief of 28 Nov), unless they sign in, set up a
-- salon or are kept from the console. Each step is in Changes.
begin;
create extension if not exists pgtap with schema extensions;
select set_config('salon.plan_check', 'off', false);
select plan(32);

-- a0 platform owner; b1 has a salon; c1 (Arabic, 40 days), c2 (10 days), c3, c4, c5 (40 days) have none.
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000000102' || x)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated',
       'authenticated', 'nosalon-' || x || '@test.local', crypt('pw-12345', gen_salt('bf')), now(),
       now() - case when x = 'c2' then interval '10 days' else interval '40 days' end, now(), '{}',
       case x when 'c1' then '{"display_name": "Layla", "language": "ar"}'::jsonb when 'c3' then '{"full_name": "Omar"}'::jsonb
              else '{}'::jsonb end
from unnest(array['a0', 'b1', 'c1', 'c2', 'c3', 'c4', 'c5']) x;
create function pg_temp.u(p text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000102' || p)::uuid $$;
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
delete from platform_admins;
insert into platform_admins (user_id) values (pg_temp.u('a0'));
update owner_emails set claimed_at = now() where claimed_at is null;
select pg_temp.salon('b1', 'Palm Salon');

-- The list: platform owners only; no one with a salon; their name and language as they gave them.
select pg_temp.as_user('b1');
select throws_ok($$ select * from admin_no_salon_accounts() $$, '42501', 'not_allowed', 'a salon owner cannot list them');
select pg_temp.as_user('a0');
select is((select count(*)::int from admin_no_salon_accounts() where user_id = pg_temp.u('b1')), 0, 'someone with a salon is not listed');
select is((select name || ' · ' || language from admin_no_salon_accounts() where user_id = pg_temp.u('c1')), 'Layla · ar',
          'the name and language they signed up with');
select is((select name from admin_no_salon_accounts() where user_id = pg_temp.u('c3')), 'Omar', 'or the name Google gave');
select is((select language from admin_no_salon_accounts() where user_id = pg_temp.u('c2')), 'en', 'English when no language is known');

-- Setup reminder: in their language, at most once a day, in Changes.
select pg_temp.as_user('b1');
select throws_ok($$ select admin_setup_reminder(pg_temp.u('c1')) $$, '42501', 'not_allowed', 'a salon owner cannot send one');
select pg_temp.as_user('a0');
select throws_ok($$ select admin_setup_reminder(pg_temp.u('b1')) $$, '22023', 'invalid_status', 'not to someone with a salon');
select lives_ok($$ select admin_setup_reminder(pg_temp.u('c1')) $$, 'a platform owner sends a reminder');
select throws_ok($$ select admin_setup_reminder(pg_temp.u('c1')) $$, '22023', 'already_sent', 'not twice in a day');
select is((select reminders from admin_no_salon_accounts() where user_id = pg_temp.u('c1')), 1, 'the list counts it');
select pg_temp.as_admin();
select is((select language || ' · ' || coalesce(business_id::text, 'no salon') || ' · ' || (data ->> 'joined') from owner_emails
           where user_id = pg_temp.u('c1') and kind = 'setup_reminder'),
          'ar · no salon · ' || ((now() - interval '40 days') at time zone 'UTC')::date, 'the email waits, in Arabic, with when they joined');
select is((select subject from platform_audit where action = 'account:setup_reminder' and actor = pg_temp.u('a0')), 'Layla',
          'Changes says who it went to');

-- Delete account: with a reason, not a platform owner, once; a new account too (the wait comes after the warning).
select pg_temp.as_user('a0');
select lives_ok($$ select admin_delete_account(pg_temp.u('c2'), 'Never set up') $$, 'a 10-day-old account can be asked for');
select throws_ok($$ select admin_delete_account(pg_temp.u('c1'), ' ') $$, '22023', 'reason_required', 'a reason is needed');
select throws_ok($$ select admin_delete_account(pg_temp.u('a0'), 'Never set up') $$, '22023', 'invalid_status', 'not a platform owner');
select ok((select admin_delete_account(pg_temp.u('c1'), 'Never set up a salon')) > now() + interval '29 days',
          'asked for: deleted in 30 days');
select throws_ok($$ select admin_delete_account(pg_temp.u('c1'), 'Again') $$, '22023', 'invalid_status', 'asked once');
select pg_temp.as_admin();

-- plan-alert takes the warning with the date it will be deleted; nothing is deleted before the warning is 30 days old.
select is((select string_agg(distinct data ->> 'delete_on', ', ') from claim_owner_emails() where kind = 'account_delete_warning'),
          ((now() + interval '30 days') at time zone 'UTC')::date::text, 'the warning says when');
select is((select count(*)::int from claim_account_deletions()), 0, 'nothing is deleted yet');
update owner_emails set claimed_at = now() - interval '8 days' where user_id = pg_temp.u('c1') and kind = 'account_delete_warning';
update account_deletions set delete_after = now() - interval '1 day' where user_id = pg_temp.u('c1');
select is((select count(*)::int from claim_account_deletions()), 0, 'a warning 8 days old is not enough');
update owner_emails set claimed_at = now() - interval '31 days' where user_id = pg_temp.u('c1') and kind = 'account_delete_warning';
select is((select count(*)::int from claim_account_deletions()), 0, 'not when nobody knows if the warning was sent');
update owner_emails set sent_at = claimed_at where user_id = pg_temp.u('c1') and kind = 'account_delete_warning';
select is((select array_agg(user_id) from claim_account_deletions()), array[pg_temp.u('c1')], '30 days after the warning, it is due');
select is((select count(*)::int from claim_account_deletions()), 0, 'taken once (again only after an hour)');
select finish_account_deletion(pg_temp.u('c1'));
select is((select outcome from account_deletions where user_id = pg_temp.u('c1')), 'deleted', 'done once deleted');
select is((select before ->> 'reason' from platform_audit where action = 'account:deleted' and subject = 'Layla'), 'Never set up a salon',
          'Changes says who and why');

-- Called off: they signed in, set up a salon, or a platform owner kept the account.
select pg_temp.as_user('a0');
select admin_delete_account(pg_temp.u('c3'), 'Never set up a salon');
select admin_delete_account(pg_temp.u('c4'), 'Never set up a salon');
select admin_delete_account(pg_temp.u('c5'), 'Never set up a salon');
select lives_ok($$ select admin_keep_account(pg_temp.u('c5')) $$, 'a platform owner keeps an account');
select throws_ok($$ select admin_keep_account(pg_temp.u('c5')) $$, '22023', 'invalid_status', 'nothing left to keep');
select pg_temp.as_admin();
update auth.users set last_sign_in_at = clock_timestamp() where id = pg_temp.u('c3');
select pg_temp.salon('c4', 'Cedar Cuts');
select is((select count(*)::int from claim_account_deletions()), 0, 'nothing to delete');
select is((select string_agg(outcome, ', ' order by outcome) from account_deletions
           where user_id in (pg_temp.u('c3'), pg_temp.u('c4'), pg_temp.u('c5'))), 'kept, salon, signed_in', 'each called off, and why');
select is((select string_agg(subject || ': ' || (after ->> 'because'), ', ' order by subject collate "C") from platform_audit where action = 'account:kept'),
          'Omar: signed_in, nosalon-c4@test.local: salon', 'in Changes when they came back');

-- Owners cannot see the deletions or take them.
select pg_temp.as_user('b1');
select throws_ok($$ select count(*) from account_deletions $$, '42501', null, 'an owner cannot read the deletions');
select throws_ok($$ select * from claim_account_deletions() $$, '42501', null, 'or take them');

select * from finish();
rollback;
