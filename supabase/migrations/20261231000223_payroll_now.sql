-- A–Z fixes, file 2 of 6: what Payroll's "out of date" box needs. payroll_changes also gives what the month comes to now
-- and what the draft says, for the commission and the net pay. Read only. Approving an out-of-date payroll was already
-- refused (approve_payroll: payroll_changed), and still is.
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

select pg_temp.patch('public.payroll_changes(uuid)',
$o$  v_missed jsonb;
begin$o$,
$n$  v_missed jsonb;
  v_draft record;
  v_now record;
begin$n$,
$o$  return jsonb_build_object(
    'generated_at', r.generated_at,$o$,
$n$  -- A month not approved yet: its commission and net pay in the draft, and as they work out now.
  select sum(l.commission_minor)::bigint as commission, sum(l.net_minor)::bigint as net into v_draft
  from payroll_lines l where l.run_id = r.id and r.status = 'generated';
  select sum(f.commission_minor)::bigint as commission, sum(f.net_minor)::bigint as net into v_now
  from public.payroll_figures(r.business_id, r.period) f where r.status = 'generated';
  return jsonb_build_object(
    'commission_draft_minor', case when r.status = 'generated' then coalesce(v_draft.commission, 0) end,
    'commission_now_minor', case when r.status = 'generated' then coalesce(v_now.commission, 0) end,
    'net_draft_minor', case when r.status = 'generated' then coalesce(v_draft.net, 0) end,
    'net_now_minor', case when r.status = 'generated' then coalesce(v_now.net, 0) end,
    'generated_at', r.generated_at,$n$);
