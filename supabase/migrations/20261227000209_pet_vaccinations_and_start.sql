-- Pet Grooming fixes, file 1 of 4: vaccinations that really stop a pet, and starting a pet's visit.
-- 1. The usual required vaccinations count until the owner chooses others. The settings screen showed them as buttons, but
--    an untouched list was saved empty, so nothing was required, nothing was missing and nothing was ever stopped.
-- 2. With blocking on, Start is checked too, not only check-in: a walk-in goes straight to the queue, and blocking may be
--    switched on (or a date pass) while a pet waits.
-- 3. start_pet_visit: let in with a reason, and say who grooms, at Start. No row is changed by this file.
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

-- ── 1. Required vaccinations ────────────────────────────────────────────────────────────────────────────────────────
-- True once the owner has saved the lists on the screen that shows what is required. An empty list with "false" was never a
-- choice; an empty list with "true" is ("nothing is required").
alter table public.pet_settings add column vaccinations_chosen boolean not null default false;

create or replace function public.pet_settings_of(p_business uuid) returns public.pet_settings
language plpgsql stable security definer set search_path = public as $$
declare
  s pet_settings;
begin
  select * into s from pet_settings where business_id = p_business;
  if s.business_id is null then
    s.business_id := p_business;
    s.small_max_g := 10000;
    s.medium_max_g := 25000;
    s.large_max_g := 40000;
    s.weight_unit := 'kg';
    s.vaccination_block := false;
    s.required_dog := '{}';
    s.required_cat := '{}';
    s.vaccinations_chosen := false;
  end if;
  if not s.vaccinations_chosen and s.required_dog = '{}' and s.required_cat = '{}' then
    s.required_dog := array['Rabies', 'DHPP', 'Bordetella'];
    s.required_cat := array['Rabies', 'FVRCP'];
  end if;
  return s;
end;
$$;

-- Only an app that shows the lists as they count sends "vaccinations_chosen": a page opened before this update still sends
-- the empty lists it was shown, and those stay "not chosen".
select pg_temp.patch('public.save_pet_settings(jsonb)',
$o$  if n.weight_unit not in ('kg', 'lb') or not$o$,
$n$  n.vaccinations_chosen := s.vaccinations_chosen or coalesce((p ->> 'vaccinations_chosen')::boolean, false);
  if n.weight_unit not in ('kg', 'lb') or not$n$,
$o$weight_unit, vaccination_block, required_dog, required_cat)
  values$o$, $n$weight_unit, vaccination_block, required_dog, required_cat, vaccinations_chosen)
  values$n$,
$o$n.required_dog, n.required_cat)
  on conflict$o$, $n$n.required_dog, n.required_cat, n.vaccinations_chosen)
  on conflict$n$,
$o$required_cat = excluded.required_cat, updated_at$o$,
$n$required_cat = excluded.required_cat, vaccinations_chosen = excluded.vaccinations_chosen, updated_at$n$);

-- ── 2. Start is stopped too ─────────────────────────────────────────────────────────────────────────────────────────
-- Checked in, but never let in with a reason: Start asks again. Payment, Ready and Picked Up are never stopped.
create or replace function public.pet_arrival_rule() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.pet_id is not null and new.status in ('waiting', 'in_progress') and new.let_in_reason is null
     and (tg_op = 'INSERT' or old.status = 'booked' or (old.status = 'waiting' and new.status = 'in_progress'))
     and (public.pet_vaccination_state(new.pet_id, public.branch_today(new.branch_id)) ->> 'stop')::boolean then
    raise exception 'vaccination_needed' using errcode = '22023';
  end if;
  return new;
end;
$$;

-- ── 3. Starting a visit at a pet salon ──────────────────────────────────────────────────────────────────────────────
-- p: {id, employee_id, let_in_reason}. The groomer is saved on the visit and on its services that have none, so the sale and
-- the commission follow. The reason is the manager's or the owner's, saved with their name. Then today's start_service: who
-- may start, the visit's state and the rule above.
create function public.start_pet_visit(p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  a appointments := public.appointment_for_update((p ->> 'id')::uuid);
  m members := public.require_can(a.branch_id, 'addToQueue');
  v_reason text := nullif(btrim(p ->> 'let_in_reason'), '');
  v_groomer uuid := nullif(p ->> 'employee_id', '')::uuid;
begin
  if a.status not in ('booked', 'waiting') then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  if v_reason is not null then
    if m.role not in ('owner', 'manager') then
      raise exception 'manager_needed' using errcode = '42501';
    end if;
    if length(v_reason) not between 3 and 300 then
      raise exception 'reason_required' using errcode = '22023';
    end if;
    if a.let_in_reason is null
       and (public.pet_vaccination_state(a.pet_id, public.branch_today(a.branch_id)) ->> 'stop')::boolean then
      update appointments set let_in_by = m.id, let_in_reason = v_reason where id = a.id;
      perform public.write_audit(a.business_id, a.branch_id, m.id, 'update', 'appointment', a.id,
        'Let a pet in without a valid vaccination: ' || v_reason);
    end if;
  end if;
  if v_groomer is not null and a.employee_id is null then
    if not exists (select 1 from employees e where e.id = v_groomer and e.branch_id = a.branch_id and e.active
                     and public.takes_clients(e.role_title)) then
      raise exception 'not_found' using errcode = 'P0002';
    end if;
    if m.role = 'staff' and v_groomer not in (select id from employees where member_id = m.id) then
      raise exception 'not_allowed' using errcode = '42501';
    end if;
    update appointments set employee_id = v_groomer, updated_at = now() where id = a.id;
    update appointment_services set employee_id = v_groomer where appointment_id = a.id and employee_id is null;
  end if;
  perform public.start_service(a.id);
end;
$$;
revoke all on function public.start_pet_visit(jsonb) from public, anon;
grant execute on function public.start_pet_visit(jsonb) to authenticated, service_role;
