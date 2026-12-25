-- A–Z fixes, file 7: three jobs that waited for somebody else's email. The server function plan-alert sends the platform's
-- emails and also deletes a closed salon's data when its 30 days are over, removes stored staff documents after a privacy
-- request, and reminds the platform owners 30 days before the company licence expires. It is woken every 10 minutes, but only
-- when an email waits; none of these three woke it, so they waited for the next email. From now on each wakes it by itself.
-- Nothing is deleted here and no date changes: the function asks the same questions as before when it is awake.
create or replace function pg_temp.patch(p_fn text, variadic p_edits text[]) returns void language plpgsql as $patch$
declare
  v_def text := pg_get_functiondef(p_fn::regprocedure);
  v_times int;
begin
  for i in 1 .. array_length(p_edits, 1) by 2 loop
    v_times := (length(v_def) - length(replace(v_def, p_edits[i], ''))) / length(p_edits[i]);
    if v_times <> 1 then
      raise exception 'patch: % has the text % times: %', p_fn, v_times, left(p_edits[i], 80);
    end if;
    v_def := replace(v_def, p_edits[i], p_edits[i + 1]);
  end loop;
  execute v_def;
end;
$patch$;

select pg_temp.patch('public.dispatch_plan_alerts()',
$o$         and not exists (select 1 from file_deletions where bucket = 'imports' and done_at is null)
$o$,
$n$         and not exists (select 1 from file_deletions where done_at is null)
         -- As claim_salon_deletions: due, and not being worked on for the last 30 minutes.
         and not exists (select 1 from salon_deletions d where d.ended_at is null and d.delete_after <= now()
                         and (d.claimed_at is null or d.claimed_at < now() - interval '30 minutes'))
         -- As claim_licence_reminder: from 30 days before, once for each date.
         and not exists (select 1 from platform_settings ps where ps.id and ps.licence_expires_on - 30 <= (now() at time zone 'Asia/Dubai')::date
                         and ps.licence_reminded_for is distinct from ps.licence_expires_on)
$n$);
