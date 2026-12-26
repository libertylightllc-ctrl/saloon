-- A–Z fixes, file 8 of 8: the receipt behind a link knows both people of a shared pet service, and that the salon is a pet
-- salon (owner's phone test, 26 Dec 2026). The page and its PDF then say "Served By: Sami, Bina" and "Pet Parent", as the
-- receipts made in the app do. Read only: no table, no right and no sale changes. Beside each line: only the bather's name,
-- never the share or the commission.
-- patch: (function, old text, new text, ...), each old text there exactly once. Anything else stops the migration.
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

select pg_temp.patch('public.public_receipt(text)',
  $o$      'sale_lines', coalesce((select jsonb_agg(jsonb_build_object($o$,
  $n$      'branches', jsonb_build_object('mode', b.mode),
      'sale_lines', coalesce((select jsonb_agg(jsonb_build_object($n$,
  $o$          'employees', (select jsonb_build_object('full_name', e.full_name) from employees e where e.id = l.employee_id)))$o$,
  $n$          'sale_line_shares', (select jsonb_build_object('employees', jsonb_build_object('full_name', e.full_name))
                               from sale_line_shares h join employees e on e.id = h.employee_id where h.sale_line_id = l.id),
          'employees', (select jsonb_build_object('full_name', e.full_name) from employees e where e.id = l.employee_id)))$n$);
