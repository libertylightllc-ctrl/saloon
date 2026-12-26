-- The technical log of the timed jobs, kept 14 days (owner, 25 Dec 2026).
-- pg_cron writes one line each time a job runs (about 3,100 a day) and never removes any: 237,137 lines and 41 of the
-- live database's 72 MB on 25 Dec. The log says only which job ran, when, and if it worked. It holds no salon data.
-- Nothing is deleted when this file runs. The job below deletes at night (03:55 UTC), the first time that same night.
select cron.schedule('job-log-14-days', '55 3 * * *',
  $$delete from cron.job_run_details where coalesce(start_time, end_time) < now() - interval '14 days'$$);
