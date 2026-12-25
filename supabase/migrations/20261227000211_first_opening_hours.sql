-- Pet Grooming fixes, file 3 of 4 (every salon type): opening hours from the first day.
-- A salon's hours already have one home, the usual hours of Special Hours (branch_week_hours): free times for staff, the
-- booking page and the calendar all read them. New salons never had any, because setup asked only for the open days. Setup
-- and "Add Branch" now send them. A salon that saved its hours keeps them, and one that didn't is asked on Home; nothing is
-- saved for anybody by this file.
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

-- p_week: [{weekday, hours: [[from, to]]}] as set_week_hours takes; p_day_end: when the day ends, for hours past midnight.
create function public.first_week_hours(p_business uuid, p_branch uuid, p_member uuid, p_week jsonb, p_day_end int) returns void
language plpgsql security definer set search_path = public as $$
declare
  d jsonb;
begin
  if p_day_end is null or p_day_end not between 0 and 360 or p_day_end % 30 <> 0 then
    raise exception 'invalid_day_end' using errcode = '22023';
  end if;
  if jsonb_typeof(p_week) <> 'array' then
    raise exception 'invalid_hours' using errcode = '22023';
  end if;
  for d in select * from jsonb_array_elements(p_week) loop
    if coalesce(d ->> 'weekday', '') !~ '^[0-6]$' or not public.valid_hours(d -> 'hours') then
      raise exception 'invalid_hours' using errcode = '22023';
    end if;
    insert into branch_week_hours (branch_id, weekday, business_id, hours)
    values (p_branch, (d ->> 'weekday')::int, p_business, d -> 'hours')
    on conflict (branch_id, weekday) do update set hours = excluded.hours;
  end loop;
  if public.week_hours_end(p_branch) > p_day_end then
    raise exception 'day_end_too_early' using errcode = '22023';
  end if;
  if p_day_end > 0 then
    insert into branch_day_rules (branch_id, from_date, business_id, timezone, day_end_min, set_by)
    values (p_branch, public.branch_today(p_branch), p_business, null, p_day_end, p_member);
  end if;
end;
$$;
revoke all on function public.first_week_hours(uuid, uuid, uuid, jsonb, int) from public, anon, authenticated;

-- Before the first month and the opening cash, so they carry the date of the salon's own day.
select pg_temp.patch('public.create_business(jsonb)',
$o$  insert into member_branches (member_id, branch_id) values (v_member, v_branch);
$o$,
$n$  insert into member_branches (member_id, branch_id) values (v_member, v_branch);
  if jsonb_typeof(p -> 'week_hours') = 'array' then
    perform public.first_week_hours(v_business, v_branch, v_member, p -> 'week_hours', coalesce((p ->> 'day_end_min')::int, 0));
  end if;
$n$);

-- A new branch: the hours typed for it, else the first branch's own, as for its other settings.
select pg_temp.patch('public.create_branch(jsonb)',
$o$  insert into member_branches (member_id, branch_id) values (m.id, v_id);
$o$,
$n$  insert into member_branches (member_id, branch_id) values (m.id, v_id);
  if jsonb_typeof(p -> 'week_hours') = 'array' then
    perform public.first_week_hours(v_business, v_id, m.id, p -> 'week_hours', coalesce((p ->> 'day_end_min')::int, 0));
  elsif exists (select 1 from branch_week_hours w where w.branch_id = f.id) then
    perform public.first_week_hours(v_business, v_id, m.id,
      (select jsonb_agg(jsonb_build_object('weekday', w.weekday, 'hours', w.hours)) from branch_week_hours w where w.branch_id = f.id),
      coalesce((select r.day_end_min from branch_day_rules r where r.branch_id = f.id order by r.from_date desc limit 1), 0));
  end if;
$n$);

-- A day switched on in Branch Settings takes the hours of the day before it that has some. Without them it would be open
-- all day and night for staff. A branch without usual hours, and days that were already open, are left as they are.
select pg_temp.patch('public.update_branch(uuid,jsonb)',
$o$into v_days from jsonb_array_elements_text(p -> 'open_days') d;$o$,
$n$into v_days from jsonb_array_elements_text(p -> 'open_days') d;
    insert into branch_week_hours (branch_id, weekday, business_id, hours)
    select p_branch, x.d, m.business_id, w.hours
    from (select d::int as d from jsonb_array_elements_text(v_days) d) x
    cross join lateral (select w0.hours from branch_week_hours w0 where w0.branch_id = p_branch
                        order by (x.d - w0.weekday + 7) % 7 limit 1) w
    where not exists (select 1 from branches b, jsonb_array_elements_text(b.opening_hours -> 'days') o
                      where b.id = p_branch and o::int = x.d)
    on conflict (branch_id, weekday) do nothing;$n$);
