-- What wakes plan-alert by itself (A–Z fixes; migration 20261231000228): a closed salon whose 30 days are over, a stored
-- file to remove, and the licence reminder. Nobody else's email is needed.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();
-- dispatch_plan_alerts answers null when it did not call the function. The address is this machine's own and never answered.
select vault.create_secret('http://127.0.0.1:9', 'project_url') where not exists (select 1 from vault.secrets where name = 'project_url');
select vault.create_secret('made-up', 'anon_key') where not exists (select 1 from vault.secrets where name = 'anon_key');
create function pg_temp.wakes() returns boolean language sql as $$ select dispatch_plan_alerts() is not null $$;
create function pg_temp.today() returns date language sql as $$ select (now() at time zone 'Asia/Dubai')::date $$;
update platform_settings set licence_expires_on = null, licence_reminded_for = null where id;
select is(pg_temp.wakes(), false, 'nothing waits: not called');

-- ── 1. A closed salon ───────────────────────────────────────────────────────────────────────────────────────────────
insert into salon_deletions (id, code, delete_after) values ('00000000-0000-0000-0000-000000156001', 'S-156', now() + interval '1 minute');
select is(pg_temp.wakes(), false, 'its 30 days are not over');
update salon_deletions set delete_after = now() where code = 'S-156';
select is(pg_temp.wakes(), true, 'they are over: called');
update salon_deletions set claimed_at = now() - interval '29 minutes' where code = 'S-156';
select is(pg_temp.wakes(), false, 'somebody is on it');
update salon_deletions set claimed_at = now() - interval '31 minutes' where code = 'S-156';
select is(pg_temp.wakes(), true, 'that failed: called again after 30 minutes');
update salon_deletions set ended_at = now(), outcome = 'kept' where code = 'S-156';
select is(pg_temp.wakes(), false, 'kept after all: not called');

-- ── 2. A stored file ────────────────────────────────────────────────────────────────────────────────────────────────
insert into file_deletions (bucket, path, reason) values ('documents', 'made-up/156.pdf', 'test');
select is(pg_temp.wakes(), true, 'a staff document to remove: called');
update file_deletions set done_at = now() where path = 'made-up/156.pdf';
select is(pg_temp.wakes(), false, 'removed: not called');
insert into file_deletions (bucket, path, reason) values ('imports', 'made-up/156.csv', 'test');
select is(pg_temp.wakes(), true, 'an import file, as before');
update file_deletions set done_at = now() where path = 'made-up/156.csv';

-- ── 3. The licence ──────────────────────────────────────────────────────────────────────────────────────────────────
update platform_settings set licence_expires_on = pg_temp.today() + 31 where id;
select is(pg_temp.wakes(), false, '31 days before: not yet');
update platform_settings set licence_expires_on = pg_temp.today() + 30 where id;
select is(pg_temp.wakes(), true, '30 days before: called');
select is((select count(*)::int from claim_licence_reminder()), 1, 'and the reminder is there to send');
select is(pg_temp.wakes(), false, 'once');
select unclaim_licence_reminder();
select is(pg_temp.wakes(), true, 'not sent: called again');
update platform_settings set licence_expires_on = null, licence_reminded_for = null where id;

-- ── As before ───────────────────────────────────────────────────────────────────────────────────────────────────────
select is(pg_temp.wakes(), false, 'nothing waits again');
select ok(not has_function_privilege('authenticated', 'public.dispatch_plan_alerts()', 'execute')
          and not has_function_privilege('anon', 'public.dispatch_plan_alerts()', 'execute'), 'nobody signed in can call it');
select * from finish();
rollback;
