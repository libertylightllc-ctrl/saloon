-- Pet Grooming fixes, file 4 of 4: all pets of a booking in one tap, each pet's visits, and one sale number.
-- 1. Ready For Pick-up and Picked Up for every pet of a booking at once. 2. A pet's own visits, for its card. 3. The number
-- on the receipt ("DT-000001") is the sale's number everywhere: the refund request still said "Sale #1001". Sales from
-- before receipt numbers keep the old one. No row is changed by this file.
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

-- ── 1. Pick-up for the whole booking ────────────────────────────────────────────────────────────────────────────────
-- Ready: this pet, and the others of the booking that have been started. Picked up: this pet, and the others that are ready.
-- A pet still waiting for its turn is never marked. One pet only stays pet_ready / pet_picked_up, and so does taking back.
create function public.pet_group_step(p_id uuid, p_step text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  a appointments := public.appointment_for_update(p_id);
  m members := public.require_can(a.branch_id, 'addToQueue');
  x record;
  v_names jsonb := '[]';
begin
  if p_step is null or p_step not in ('ready', 'pickedUp') then
    raise exception 'invalid_input' using errcode = '22023';
  end if;
  for x in
    select o.id, coalesce(t.name, o.customer_name) as name from appointments o left join pets t on t.id = o.pet_id
    where o.id = a.id
       or (a.group_id is not null and o.group_id = a.group_id and o.business_date = a.business_date and o.pet_id is not null
           and o.picked_up_at is null
           and case p_step when 'ready' then o.ready_at is null and o.status in ('in_progress', 'completed')
                           else o.ready_at is not null and o.status in ('waiting', 'in_progress', 'completed') end
           -- A groomer marks their own; the front desk and the owner everyone's.
           and (m.role <> 'staff' or o.employee_id is null
                or o.employee_id in (select e.id from employees e where e.member_id = m.id)))
    order by o.scheduled_at, t.name, o.id
  loop
    if p_step = 'ready' then
      perform public.pet_ready(x.id);
    else
      perform public.pet_picked_up(x.id);
    end if;
    v_names := v_names || to_jsonb(x.name);
  end loop;
  return v_names;
end;
$$;

-- ── 2. A pet's visits ───────────────────────────────────────────────────────────────────────────────────────────────
-- What was done for each pet, newest first: from the sale, so a Quick Sale for a pet counts too. A groomer sees their own
-- work only, as on the client's card.
create function public.pet_visits(p_branch uuid, p_customer uuid)
returns table (pet_id uuid, sale_id uuid, business_date date, services text[], staff_name text)
language plpgsql stable security definer set search_path = public as $$
declare
  m members := public.require_can(p_branch, 'viewCustomers');
  v_all boolean := public.role_level(m.role, 'viewCustomers') = 'yes';
begin
  if not exists (select 1 from customers c where c.id = p_customer and c.business_id = m.business_id)
     or (not v_all and p_customer not in (select public.my_client_ids(m.id))) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return query
    select l.pet_id, s.id, s.business_date, array_agg(l.name_snapshot order by l.name_snapshot),
           string_agg(distinct e.full_name, ', ')
    from sale_lines l join sales s on s.id = l.sale_id join pets t on t.id = l.pet_id left join employees e on e.id = l.employee_id
    where t.customer_id = p_customer and s.business_id = m.business_id and l.kind = 'service' and s.status <> 'refunded'
      and (v_all or l.employee_id in (select x.id from employees x where x.member_id = m.id))
    group by l.pet_id, s.id, s.business_date, s.created_at
    order by s.created_at desc
    limit 200;
end;
$$;
revoke all on function public.pet_group_step(uuid, text), public.pet_visits(uuid, uuid) from public, anon;
grant execute on function public.pet_group_step(uuid, text), public.pet_visits(uuid, uuid) to authenticated, service_role;

-- A groomer's client card: the pets of each visit and booking, and the receipt's number.
select pg_temp.patch('public.client_card(uuid,uuid)',
$o$        select s.id, s.number, s.business_date, s.created_at, s.status,$o$,
$n$        select s.id, s.number, s.receipt_no, s.business_date, s.created_at, s.status,
               (select jsonb_agg(distinct t.name) from sale_lines sl join pets t on t.id = sl.pet_id
                where sl.sale_id = s.id and (v_all or sl.employee_id in (select e.id from employees e
                                                                        where e.member_id = m.id))) as pets,$n$,
$o$        'status', a.status) order by a.scheduled_at)$o$,
$n$        'status', a.status, 'pet', (select t.name from pets t where t.id = a.pet_id)) order by a.scheduled_at)$n$);

-- ── 3. One sale number ──────────────────────────────────────────────────────────────────────────────────────────────
select pg_temp.patch('public.request_refund(jsonb)',
$o$' on sale #' || s.number || ': '$o$, $n$' on sale ' || coalesce(s.receipt_no, '#' || s.number) || ': '$n$);
select pg_temp.patch('public.on_refund_requested()',
$o$'Sale #' || s.number || ' · '$o$, $n$'Sale ' || coalesce(s.receipt_no, '#' || s.number) || ' · '$n$,
$o$jsonb_build_object('number', s.number, $o$,
$n$jsonb_build_object('number', s.number, 'receipt_no', s.receipt_no, $n$);
