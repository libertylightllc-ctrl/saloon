-- Release 6B-1, file 7 of 7: the pet report (Advanced and Team), and the lists that keep, copy and erase a salon's data.
-- Changes a few lines of functions that are already live. patch: (function, old text, new text, ...), each old text there
-- exactly once. swap: the same text in several places, counted. Anything else stops the migration.
create or replace function pg_temp.swap(p_fn text, p_old text, p_new text, p_count int) returns void language plpgsql as $patch$
declare
  v_def text := pg_get_functiondef(p_fn::regprocedure);
  v_times int := (length(v_def) - length(replace(v_def, p_old, ''))) / length(p_old);
begin
  if v_times <> p_count then
    raise exception 'swap: % has the text % times: %', p_fn, v_times, left(p_old, 80);
  end if;
  execute replace(v_def, p_old, p_new);
end;
$patch$;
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

insert into public.advanced_features (feature, sort) values ('pet_report', 14);

-- One month at one branch: visits by kind and size, vaccinations ending, pets due today, and how many pets came back.
create function public.report_pets(p_branch uuid, p_month text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  m members := public.require_report(p_branch);
  b record;
begin
  if not public.plan_has(m.business_id, 'pet_report') then
    raise exception 'plan_feature: pet_report' using errcode = 'PT402';
  end if;
  if coalesce(p_month, '') !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' then
    raise exception 'invalid_period' using errcode = '22023';
  end if;
  b := public.month_bounds(p_month);
  return (
    with visits as (
      -- A finished booking, or a pet's services on a quick sale: one visit per pet and day.
      select distinct on (x.pet_id, x.day) x.pet_id, x.day, t.kind, coalesce(x.size, t.size) as size
      from (select a.pet_id, a.business_date as day, a.pet_size as size, 1 as o from appointments a
            where a.branch_id = p_branch and a.status = 'completed' and a.pet_id is not null
            union all
            select l.pet_id, s.business_date, null, 2 from sale_lines l join sales s on s.id = l.sale_id
            where s.branch_id = p_branch and l.pet_id is not null and l.kind in ('service', 'package_use', 'membership_use')
              and s.status <> 'refunded') x
      join pets t on t.id = x.pet_id
      order by x.pet_id, x.day, x.o
    ), month as (select v.*, exists (select 1 from visits e where e.pet_id = v.pet_id and e.day < v.day) as again
                 from visits v where v.day between b.d_from and b.d_to)
    select jsonb_build_object('month', p_month,
      'visits', (select count(*) from month),
      'pets', (select count(distinct pet_id) from month),
      'by_kind', coalesce((select jsonb_agg(jsonb_build_object('kind', k.kind, 'visits', k.n) order by k.n desc, k.kind)
                           from (select kind, count(*) as n from month group by kind) k), '[]'),
      'by_size', coalesce((select jsonb_agg(jsonb_build_object('size', k.size, 'visits', k.n)
                                            order by array_position(array['small', 'medium', 'large', 'giant'], k.size) nulls last)
                           from (select size, count(*) as n from month group by size) k), '[]'),
      -- Pets that had been here before.
      'came_back', (select count(distinct pet_id) from month where again),
      -- Pets that came within 30 days after a reminder.
      'after_reminder', (select count(distinct v.pet_id) from month v
                         where exists (select 1 from pet_reminders r where r.pet_id = v.pet_id and v.day between r.reminded_on and r.reminded_on + 30)),
      'vaccinations_ending', (select count(*) from public.vaccinations_ending(m.business_id, b.d_from, b.d_to)),
      'pets_due', (select count(*) from public.pets_due_on(m.business_id, public.branch_today(p_branch)) d where d.branch_id = p_branch)));
end;
$$;
revoke all on function public.report_pets(uuid, text) from public, anon;
grant execute on function public.report_pets(uuid, text) to authenticated;

-- ── Backup, one person's copy, erasing ──────────────────────────────────────────────────────────────────────────────
select pg_temp.patch('public.export_files()',
$o$    ('booking_groups', null, null, 'id'),$o$,
$n$    ('booking_groups', null, null, 'id'),
    ('sale_line_shares', null, null, 'sale_line_id'), ('pet_reminders', null, null, 'id'), ('report_cards', null, null, 'appointment_id'),$n$);
select pg_temp.patch('public.admin_person_export(uuid,text,uuid,text)',
$o$      -- Release 4: their addresses and home visits.$o$,
$n$      -- Release 6B: the bather's part of their sales, when they were reminded, and their report cards (never the private link).
      'sale_line_shares', (select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from sale_line_shares x join sale_lines l on l.id = x.sale_line_id
                           join sales s on s.id = l.sale_id where s.customer_id = p_id),
      'pet_reminders', (select coalesce(jsonb_agg(to_jsonb(r) order by r.reminded_on), '[]'::jsonb) from pet_reminders r
                        join pets t on t.id = r.pet_id where t.customer_id = p_id),
      'report_cards', (select coalesce(jsonb_agg(to_jsonb(r) - 'token' order by r.created_at), '[]'::jsonb) from report_cards r
                       join appointments a on a.id = r.appointment_id where a.customer_id = p_id),
      -- Release 4: their addresses and home visits.$n$,
$o$from sale_lines l where l.employee_id = p_id),$o$,
$n$from sale_lines l where l.employee_id = p_id),
      'sale_line_shares', (select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from sale_line_shares x where x.employee_id = p_id),
      'shared_tips', (select coalesce(jsonb_agg(jsonb_build_object('sale_id', x.id, 'business_date', x.business_date, 'amount_minor', x.tip_bather_minor)
                                                order by x.business_date), '[]'::jsonb) from sales x where x.tip_bather_id = p_id),$n$);
-- Erasing a customer closes the links to their pets' report cards at once.
select pg_temp.patch('public.forget_pets(uuid)',
$o$  delete from pet_vaccinations where$o$,
$n$  delete from report_cards where appointment_id in (select a.id from appointments a where a.customer_id = p_customer
    or a.pet_id in (select id from pets where customer_id = p_customer));
  delete from pet_reminders where pet_id in (select id from pets where customer_id = p_customer);
  delete from pet_vaccinations where$n$);
select pg_temp.patch('public.purge_salon(uuid)',
$o$  delete from pet_vaccinations where business_id = b.id;$o$,
$n$  delete from report_cards where business_id = b.id;
  delete from pet_reminders where business_id = b.id;
  delete from pet_vaccinations where business_id = b.id;$n$);
