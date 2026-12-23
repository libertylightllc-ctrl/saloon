-- Plans during free time (owner, 23 Dec 2026): a salon can pay for a plan at any time in its free time, and the paid time
-- always starts the day after the free time ends. Until now only a trial's or a pilot's free days counted. A salon that
-- has paid before is 'paid' even while it has free days ahead, so its next plan (or an upgrade bought in the free time)
-- would have started today. "Free for good" stays as it was. Only three functions change; no row is touched.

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

select pg_temp.patch('public.plan_next_period(uuid, int)',
  $o$  v_free := case when s.access_type in ('trial', 'pilot') then s.free_until end;$o$,
  $n$  v_free := case when s.access_type <> 'comp' then s.free_until end;$n$);
select pg_temp.patch('public.plan_choice(uuid, text, int)',
  $o$  v_free := case when s.access_type in ('trial', 'pilot') then s.free_until end;$o$,
  $n$  v_free := case when s.access_type <> 'comp' then s.free_until end;$n$);
select pg_temp.patch('public.plan_apply(uuid, text, int, bigint)',
  $o$greatest(v_today, case when s.access_type in ('trial', 'pilot') then s.free_until end + 1);$o$,
  $n$greatest(v_today, case when s.access_type <> 'comp' then s.free_until end + 1);$n$);
