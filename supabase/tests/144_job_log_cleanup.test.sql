-- The timed jobs' log is kept 14 days (migration 213): only older lines go, and nothing else is touched.
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);
select is((select count(*)::int from cron.job where jobname = 'job-log-14-days'), 1, 'one cleanup job');
select is((select schedule from cron.job where jobname = 'job-log-14-days'), '55 3 * * *', 'every night');
select ok((select active from cron.job where jobname = 'job-log-14-days'), 'switched on');

create temp table jobs_before as select jobid, jobname, schedule, command, active from cron.job;
insert into cron.job_run_details (jobid, runid, job_pid, database, username, command, status, return_message, start_time, end_time)
select 1, 900000000 + n, 1, current_database(), current_user, 'select 1', case when n = 2 then 'failed' else 'succeeded' end, '', t, t
from (values (1, now() - interval '30 days'), (2, now() - interval '14 days 1 minute'), (3, now() - interval '13 days 23 hours'),
             (4, now()), (5, null::timestamptz)) v(n, t);
do $$ begin execute (select command from cron.job where jobname = 'job-log-14-days'); end $$;
select is((select array_agg(runid - 900000000 order by runid)::int[] from cron.job_run_details where runid > 900000000), array[3, 4, 5],
  'older than 14 days goes, worked or failed; newer lines and one that has not started stay');
select is((select count(*)::int from cron.job_run_details where start_time < now() - interval '14 days'), 0, 'no old line is left');
do $$ begin execute (select command from cron.job where jobname = 'job-log-14-days'); end $$;
select is((select count(*)::int from cron.job_run_details where runid > 900000000), 3, 'a second run changes nothing');
select is((select count(*)::int from (table jobs_before except select jobid, jobname, schedule, command, active from cron.job) x), 0,
  'the jobs themselves stay as they are');
-- pg_cron itself lets every database role delete, but only the lines of its own jobs. No login owns a job.
create function pg_temp.try_delete(p_role text) returns int language plpgsql as $$
declare n int;
begin
  perform set_config('role', p_role, true);
  begin
    delete from cron.job_run_details; get diagnostics n = row_count;
  exception when insufficient_privilege then n := 0; end;
  perform set_config('role', 'postgres', true);
  return n;
end $$;
select is(pg_temp.try_delete('authenticated') + pg_temp.try_delete('anon'), 0, 'no login can delete a line of the log');
select * from finish();
rollback;
