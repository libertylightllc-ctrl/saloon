-- A–Z fixes, file 6 of 6: the salon's own records that were missing from its backup file. The owner's Backup & Recovery and
-- the console's export read the same list of files; this is the console's side of it, and the one record of these the owner
-- could not read yet. No row is changed.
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

-- Which bookings belong together: the owner may read it (the private link of the visit, token, stays closed to everybody).
create policy "the owner reads visits of several bookings" on public.booking_groups for select to authenticated
  using (business_id in (select public.my_business_ids(array['owner']::member_role[])));

select pg_temp.patch('public.export_files()',
$o$    ('attendance', null, null, 'id'),$o$,
$n$    ('attendance', null, null, 'id'), ('attendance_breaks', null, null, 'id'),
    -- A–Z check: approvals, notes about customers, messages sent, deliveries, pauses, records taken off, and who works where.
    ('approvals', null, null, 'id'), ('customer_notes', null, null, 'id'), ('booking_messages', null, null, 'id'),
    ('deliveries', null, null, 'id'), ('delivery_lines', null, null, 'id'), ('membership_pauses', null, null, 'id'),
    ('compliance_removals', null, null, 'id'), ('member_branches', 'members', 'member_id', 'member_id'),$n$);
