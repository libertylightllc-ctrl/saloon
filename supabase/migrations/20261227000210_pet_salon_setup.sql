-- Pet Grooming fixes, file 2 of 4: what a new pet salon starts with, and its records.
-- 1. The job "Bather". 2. Round starter prices for every size. 3. The pet facility approval in the register, under the name
-- the owner's own city gives it. 4. Tubs, dryers and crates in a pet salon's hygiene log. No row is changed by this file.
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

-- ── 1. Jobs ─────────────────────────────────────────────────────────────────────────────────────────────────────────
-- A bather is booked for services like a groomer (takes_clients says yes to every job it does not name).
alter table public.employees drop constraint employees_role_title_check;
alter table public.employees add constraint employees_role_title_check check (role_title = any (array[
  'staff', 'therapist', 'nail_technician', 'makeup_artist', 'receptionist', 'cashier', 'manager', 'assistant',
  'accountant', 'bather']));

-- ── 2. Starter prices ───────────────────────────────────────────────────────────────────────────────────────────────
-- A size's price is the small one and a quarter, a half or all of it more, to the nearest AED 10 before it is converted to
-- the salon's currency: a medium Full Groom is AED 190, not 187.50. Salons that exist keep their prices.
select pg_temp.patch('public.seed_mode_catalogue(uuid,uuid,public.salon_mode,jsonb)',
$o$public.starter_price((s ->> 2)::bigint * z.pct / 100, v_currency),$o$,
$n$public.starter_price((round((s ->> 2)::numeric * z.pct / 100000) * 1000)::bigint, v_currency),$n$);

-- ── 3. The pet facility approval ────────────────────────────────────────────────────────────────────────────────────
-- What the owner's city or country calls it ("Veterinary Section Permit"). Empty: the app's own words for it.
alter table public.compliance_documents add column local_name text check (length(local_name) between 1 and 60);

create or replace function public.compliance_template(p_business uuid) returns table (doc_type text, holder_type text)
language sql stable security definer set search_path = public as $$
  select t.doc_type, t.holder_type from (values
    ('trade_licence', 'company', true), ('ejari', 'premises', true), ('pest_control', 'premises', true),
    ('civil_defence', 'premises', true), ('health_card', 'employee', true), ('visa', 'employee', true),
    ('vaccination', 'employee', true), ('business_licence', 'company', false), ('lease', 'premises', false)
  ) t(doc_type, holder_type, uae)
  where t.uae = (coalesce((select country_code from businesses where id = p_business), 'AE') = 'AE')
  union all
  select 'pet_permit', 'premises'
  where exists (select 1 from branches where business_id = p_business and mode::text = 'pets')
$$;
-- Only the branches that groom pets need it.
select pg_temp.patch('public.compliance_status(uuid)',
$o$    where b.business_id = p_business and t.holder_type <> 'employee'$o$,
$n$    where b.business_id = p_business and t.holder_type <> 'employee'
      and (t.doc_type <> 'pet_permit' or b.mode::text = 'pets')$n$);
select pg_temp.patch('public.doc_label(text)',
$o$when 'lease' then$o$, $n$when 'pet_permit' then 'Pet facility approval' when 'lease' then$n$);
-- A renewed record keeps its local name unless another is typed.
select pg_temp.patch('public.save_document(jsonb)',
$o$renewal_cost_minor, reminder_days, version, previous_id, created_by)$o$,
$n$renewal_cost_minor, reminder_days, version, previous_id, created_by, local_name)$n$,
$o$coalesce(prev.version, 0) + 1, prev.id, m.id)$o$,
$n$coalesce(prev.version, 0) + 1, prev.id, m.id,
          case when v_type = 'pet_permit' then
            case when p ? 'local_name' then nullif(left(btrim(p ->> 'local_name'), 60), '') else prev.local_name end end)$n$);
select pg_temp.patch('public.update_document(jsonb)',
$o$      renewal_cost_minor = v_cost, reminder_days = v_reminder
$o$,
$n$      renewal_cost_minor = v_cost, reminder_days = v_reminder,
      local_name = case when doc_type = 'pet_permit' and p ? 'local_name'
                        then nullif(left(btrim(p ->> 'local_name'), 60), '') else local_name end
$n$);

-- ── 4. The hygiene log ──────────────────────────────────────────────────────────────────────────────────────────────
create function public.branch_hygiene_items(p_branch uuid) returns text[]
language sql stable security definer set search_path = public as $$
  select public.hygiene_items() || case when (select b.mode::text from branches b where b.id = p_branch) = 'pets'
                                        then array['tubs_cleaned', 'dryers_cleaned', 'crates_cleaned'] else '{}'::text[] end
$$;
revoke all on function public.branch_hygiene_items(uuid) from public, anon, authenticated;
select pg_temp.patch('public.sign_hygiene_log(jsonb)',
$o$in array public.hygiene_items() loop$o$, $n$in array public.branch_hygiene_items(v_branch) loop$n$,
$o$array_length(public.hygiene_items(), 1)$o$, $n$array_length(public.branch_hygiene_items(v_branch), 1)$n$);
