-- A new salon's Home also for a manager (owner, 30 Dec 2026). No table, no column and no saved record changes: one function.
-- Until now only the owner could read which setup steps are done. A manager of the branch now reads four of them, each only yes or
-- no: services, staff, online booking, first sale. The other nine stay the owner's. Front desk, stylists and accountants get
-- "not_allowed" as before.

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

select pg_temp.patch('public.help_getting_started(uuid)',
  $o$array['owner']::member_role[]$o$, $n$array['owner', 'manager']::member_role[]$n$,
  $o$  return jsonb_build_object($o$,
  $n$  return (select case when m.role = 'owner' then j else jsonb_build_object(
      'services', j -> 'services', 'staff', j -> 'staff', 'booking', j -> 'booking', 'first_sale', j -> 'first_sale') end
    from (select jsonb_build_object($n$,
  $o$    'loyalty', not (array['loyalty_off'] <@ public.help_setup_checks_for(p_branch, 'owner')));$o$,
  $n$    'loyalty', not (array['loyalty_off'] <@ public.help_setup_checks_for(p_branch, 'owner'))) as j) x);$n$);
