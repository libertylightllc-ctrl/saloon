-- A–Z fixes, file 5 of 6: whether a branch has set its opening hours. The open days are all on from the first day, so on
-- their own they said "Open every day" about a salon that had set nothing. hours_set: at least one weekday has usual hours
-- (Special Hours → Usual Hours). The public pages show the open days only then. The times customers can book do not change.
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

-- The booking page, for people and for pets.
select pg_temp.patch('public.public_booking_page(text)',
$o$      'open_days', b.opening_hours -> 'days', 'currency', bu.currency,$o$,
$n$      'open_days', b.opening_hours -> 'days',
      'hours_set', exists (select 1 from branch_week_hours w where w.branch_id = b.id), 'currency', bu.currency,$n$);
-- A customer's own booking, from its private link.
select pg_temp.patch('public.public_booking(text)',
$o$      'open_days', coalesce(b.opening_hours -> 'days', '[0,1,2,3,4,5,6]'::jsonb),$o$,
$n$      'open_days', coalesce(b.opening_hours -> 'days', '[0,1,2,3,4,5,6]'::jsonb),
      'hours_set', exists (select 1 from branch_week_hours w where w.branch_id = b.id),$n$);
-- Help and its assistant: the hours are missing when none are set (before: only when no day was open, which never was).
select pg_temp.patch('public.help_setup_checks_for(uuid,text)',
$o$    if coalesce(jsonb_array_length(b.opening_hours -> 'days'), 0) = 0 then out := out || 'hours_missing'::text; end if;$o$,
$n$    if not exists (select 1 from branch_week_hours w where w.branch_id = p_branch) then out := out || 'hours_missing'::text; end if;$n$);
