-- Release 6B-1, file 6 of 7: Pets Due (who to ask back) and the report card after a visit. On every plan.
-- Nothing is sent by itself: the salon opens a ready message and sends it from its own phone.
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

-- ── Pets Due ────────────────────────────────────────────────────────────────────────────────────────────────────────
alter table public.pet_settings add column rebook_days int not null default 42 check (rebook_days between 1 and 730);
alter table public.pets add column rebook_days int check (rebook_days between 0 and 730);   -- empty = the salon's; 0 = never
alter table public.customers add column no_reminders boolean not null default false;        -- they said no; booking messages still work

create table public.pet_reminders (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  branch_id uuid not null references public.branches (id) on delete cascade,   -- the pet's branch that day
  pet_id uuid not null references public.pets (id),
  reminded_on date not null,
  reminded_by uuid references public.members (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (pet_id, reminded_on)
);
create index pet_reminders_business on public.pet_reminders (business_id, reminded_on);
alter table public.pet_reminders enable row level security;
revoke all on public.pet_reminders from public, anon, authenticated;
grant select on public.pet_reminders to authenticated;
create policy "customer book reads pet reminders" on public.pet_reminders for select to authenticated
  using (business_id in (select public.my_business_ids_can('manageCustomers')) and branch_id in (select public.my_branch_ids()));
create trigger pet_reminders_plan before insert or update on public.pet_reminders for each row execute function public.gate_plan();
create trigger pet_reminders_broadcast after insert or update or delete on public.pet_reminders
  for each row execute function public.broadcast_change('business');

select pg_temp.patch('public.pet_settings_of(uuid)',
$o$    s.vaccination_block := false;$o$, $n$    s.vaccination_block := false;
    s.rebook_days := 42;$n$);
select pg_temp.patch('public.save_pet_settings(jsonb)',
$o$  if p ? 'required_dog' then$o$, $n$  n.rebook_days := coalesce(nullif(p ->> 'rebook_days', '')::int, s.rebook_days);
  if p ? 'required_dog' then$n$,
$o$     or not public.pet_warnings_ok(n.required_dog)$o$, $n$     or n.rebook_days not between 1 and 730 or not public.pet_warnings_ok(n.required_dog)$n$,
$o$required_dog, required_cat, vaccinations_chosen)
  values$o$, $n$required_dog, required_cat, vaccinations_chosen, rebook_days)
  values$n$,
$o$n.required_dog, n.required_cat, n.vaccinations_chosen)$o$, $n$n.required_dog, n.required_cat, n.vaccinations_chosen, n.rebook_days)$n$,
$o$vaccinations_chosen = excluded.vaccinations_chosen,$o$, $n$vaccinations_chosen = excluded.vaccinations_chosen, rebook_days = excluded.rebook_days,$n$);
select pg_temp.patch('public.save_pet(jsonb)',
$o$  -- A dog's size follows its weight unless someone picked one.$o$,
$n$  if coalesce(nullif(p ->> 'rebook_days', '')::int, 0) not between 0 and 730 then
    raise exception 'invalid_input' using errcode = '22023';
  end if;
  -- A dog's size follows its weight unless someone picked one.$n$,
$o$allergies, warnings, notes, created_by)$o$, $n$allergies, warnings, notes, created_by, rebook_days)$n$,
$o$            nullif(btrim(p ->> 'notes'), ''), m.id)$o$, $n$            nullif(btrim(p ->> 'notes'), ''), m.id, nullif(p ->> 'rebook_days', '')::int)$n$,
$o$warnings = v_warnings, notes = nullif(btrim(p ->> 'notes'), ''),$o$,
$n$warnings = v_warnings, notes = nullif(btrim(p ->> 'notes'), ''),
      -- Only when sent, so a screen that doesn't know it yet never clears it.
      rebook_days = case when p ? 'rebook_days' then nullif(p ->> 'rebook_days', '')::int else rebook_days end,$n$);
select pg_temp.patch('public.pets_json(uuid,date)',
$o$    'notes', t.notes,$o$, $n$    'notes', t.notes, 'rebook_days', t.rebook_days,$n$);
select pg_temp.patch('public.client_card(uuid,uuid)',
$o$'tags', c.tags,$o$, $n$'tags', c.tags, 'no_reminders', c.no_reminders,$n$);
select pg_temp.patch('public.merge_customers(uuid,uuid,uuid)',
$o$    marketing_opt_in = k.marketing_opt_in or d.marketing_opt_in,$o$,
$n$    marketing_opt_in = k.marketing_opt_in or d.marketing_opt_in,
    no_reminders = k.no_reminders or d.no_reminders,   -- a "no" is never lost$n$);

-- The pets to ask back on a day: their time has passed since the last finished visit (the pet's own time, else the
-- salon's), nothing booked, still with us, and not reminded in the last two weeks. A pet belongs to the branch of its last
-- finished visit.
create function public.pets_due_on(p_business uuid, p_on date) returns table (pet_id uuid, customer_id uuid, branch_id uuid, last_on date, due_on date)
language sql stable security definer set search_path = public as $$
  select t.id, t.customer_id, v.branch_id, v.last_on, v.last_on + d.days
  from pets t
  join customers c on c.id = t.customer_id and c.deleted_at is null and c.merged_into is null and not c.no_reminders
  cross join lateral (select coalesce(t.rebook_days, (public.pet_settings_of(p_business)).rebook_days) as days) d
  cross join lateral (select y.branch_id, y.last_on from (
      select a.branch_id, a.business_date as last_on, a.scheduled_at as at from appointments a where a.pet_id = t.id and a.status = 'completed'
      union all
      select s.branch_id, s.business_date, s.created_at from sale_lines l join sales s on s.id = l.sale_id
      where l.pet_id = t.id and l.kind in ('service', 'package_use', 'membership_use') and s.status <> 'refunded') y
    order by y.last_on desc, y.at desc nulls last, y.branch_id limit 1) v
  where t.business_id = p_business and t.gone_at is null and d.days > 0 and v.last_on + d.days <= p_on
    and not exists (select 1 from appointments a where a.pet_id = t.id
                      and (a.status in ('waiting', 'in_progress') or (a.status = 'booked' and a.business_date >= p_on)))
    and not exists (select 1 from pet_reminders r where r.pet_id = t.id and r.reminded_on > p_on - 14)
$$;
revoke all on function public.pets_due_on(uuid, date) from public, anon, authenticated;

-- Whose pets: one branch's, for whoever works there; every branch's (p_all) only for the owner.
create function public.pets_due_reader(p_branch uuid, p_all boolean) returns public.members
language plpgsql stable security definer set search_path = public as $$
declare
  m members := public.require_can(p_branch, 'manageCustomers');
begin
  if coalesce(p_all, false) and m.role <> 'owner' then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return m;
end;
$$;
revoke all on function public.pets_due_reader(uuid, boolean) from public, anon, authenticated;
-- One line per pet parent with their pets that are due at this branch, the longest waiting first. The owner can ask for all
-- branches; each pet carries its branch.
create function public.pets_due(p_branch uuid, p_all boolean default false) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  m members := public.pets_due_reader(p_branch, p_all);
begin
  return coalesce((select jsonb_agg(x.line order by x.first_due, x.name) from (
    select min(d.due_on) as first_due, c.name, jsonb_build_object('customer_id', c.id, 'customer_name', c.name, 'language', c.language,
             'phone', case when public.sees_phones(m, p_branch) then c.phone end, 'phone_hidden', not public.sees_phones(m, p_branch),
             'pets', jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'kind', t.kind, 'last_on', d.last_on, 'due_on', d.due_on,
                                                 'branch_id', b.id, 'branch_name', b.name)
                               order by d.due_on, t.name)) as line
    from public.pets_due_on(m.business_id, public.branch_today(p_branch)) d
    join pets t on t.id = d.pet_id join customers c on c.id = d.customer_id join branches b on b.id = d.branch_id
    where coalesce(p_all, false) or d.branch_id = p_branch
    group by c.id) x), '[]');
end;
$$;
-- "Reminded": who and when, and the pets leave the list for two weeks. p_undo takes back today's tap.
create function public.mark_pets_reminded(p_branch uuid, p_customer uuid, p_undo boolean default false, p_all boolean default false) returns int
language plpgsql security definer set search_path = public as $$
declare
  m members := public.pets_due_reader(p_branch, p_all);
  v_today date := public.branch_today(p_branch);
  n int;
begin
  if not exists (select 1 from customers c where c.id = p_customer and c.business_id = m.business_id and c.deleted_at is null) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if p_undo then
    delete from pet_reminders where reminded_on = v_today and pet_id in (select id from pets where customer_id = p_customer)
      and (coalesce(p_all, false) or branch_id = p_branch);
  else
    insert into pet_reminders (business_id, branch_id, pet_id, reminded_on, reminded_by)
    select m.business_id, d.branch_id, d.pet_id, v_today, m.id from public.pets_due_on(m.business_id, v_today) d
    where d.customer_id = p_customer and (coalesce(p_all, false) or d.branch_id = p_branch)
    on conflict (pet_id, reminded_on) do nothing;
  end if;
  get diagnostics n = row_count;
  if n > 0 then
    perform public.write_audit(m.business_id, p_branch, m.id, 'update', 'customer', p_customer,
      case when p_undo then 'Took back a rebooking reminder for ' else 'Reminded to book again: ' end || (select name from customers where id = p_customer));
  end if;
  return n;
end;
$$;
create function public.set_no_reminders(p_customer uuid, p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
declare
  c customers;
  m members;
begin
  select * into c from customers where id = p_customer and deleted_at is null and merged_into is null for update;
  if c.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  m := public.require_can_business(c.business_id, 'manageCustomers');
  if c.no_reminders is distinct from coalesce(p_on, false) then
    update customers set no_reminders = coalesce(p_on, false) where id = c.id;
    perform public.write_audit(c.business_id, null, m.id, 'update', 'customer', c.id,
      case when coalesce(p_on, false) then 'No reminders for ' else 'Reminders allowed again for ' end || c.name);
  end if;
end;
$$;
revoke all on function public.pets_due(uuid, boolean), public.mark_pets_reminded(uuid, uuid, boolean, boolean), public.set_no_reminders(uuid, boolean) from public, anon;
grant execute on function public.pets_due(uuid, boolean), public.mark_pets_reminded(uuid, uuid, boolean, boolean), public.set_no_reminders(uuid, boolean) to authenticated;

-- Once a week, Monday at 9 on the branch's own clock, about the branch's own pets, to its managers (the owner without one), as for vaccinations.
create function public.notify_pets_due(p_now timestamptz default now()) returns int
language plpgsql security definer set search_path = public as $$
declare
  b branches;
  v_local timestamp;
  v_count int;
  n int := 0;
begin
  for b in select * from branches where mode::text = 'pets' loop
    v_local := p_now at time zone public.branch_tz(b.id);
    if extract(isodow from v_local) <> 1 or extract(hour from v_local) <> 9 then
      continue;
    end if;
    select count(*) into v_count from public.pets_due_on(b.business_id, v_local::date) d where d.branch_id = b.id;
    if v_count > 0 then
      n := n + public.notify(b.business_id, b.id, array['manager']::member_role[], 'pets_due', 'Pets due for a visit', v_count || ' to remind',
        'pet_reminders', null, jsonb_build_object('count', v_count), 'pets_due:' || b.id || ':' || to_char(v_local, 'IYYY-IW'),
        p_now + interval '6 days', false, true);
    end if;
  end loop;
  return n;
end;
$$;
revoke all on function public.notify_pets_due(timestamptz) from public, anon, authenticated;
-- Sunday and Monday by the server's clock hold every salon's Monday 9 o'clock.
select cron.schedule('pets-due', '14 * * * 0,1', 'select public.notify_pets_due()');

-- ── Report card ─────────────────────────────────────────────────────────────────────────────────────────────────────
-- A note for the pet parent and a next date (a suggestion: it books nothing), behind a private link for 30 days.
create table public.report_cards (
  appointment_id uuid primary key references public.appointments (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete cascade,
  branch_id uuid not null references public.branches (id) on delete cascade,
  token text not null unique default public.new_booking_token(),
  note text check (length(btrim(note)) between 1 and 500),
  next_on date,
  link_ends_at timestamptz not null default now() + interval '30 days',
  created_by uuid references public.members (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index report_cards_business on public.report_cards (business_id);
alter table public.report_cards enable row level security;
revoke all on public.report_cards from public, anon, authenticated;
-- The private link is not among them, as for bookings of several pets.
grant select (appointment_id, business_id, branch_id, note, next_on, link_ends_at, created_by, created_at, updated_at)
  on public.report_cards to authenticated;
create policy "who reads the booking reads its report card" on public.report_cards for select to authenticated
  using (appointment_id in (select a.id from public.appointments a));
create trigger report_cards_plan before insert or update on public.report_cards for each row execute function public.gate_plan();
create trigger report_cards_broadcast after insert or update or delete on public.report_cards
  for each row execute function public.broadcast_change('branch');

-- Written at Ready, or after: note and next_on. Whoever may message about the booking: the front desk, and the two people
-- of the visit. Each save gives the link 30 days again.
create function public.save_report_card(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  a appointments := public.appointment_for_update((p ->> 'id')::uuid);
  m members := public.booking_messenger(a);
  v_note text := nullif(btrim(p ->> 'note'), '');
  v_next date := nullif(p ->> 'next_on', '')::date;
  v_today date := public.branch_today(a.branch_id);
  c report_cards;
begin
  if a.pet_id is null or a.status not in ('waiting', 'in_progress', 'completed') then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  if length(coalesce(v_note, '')) > 500 then
    raise exception 'too_long' using errcode = '22023';
  end if;
  if v_next is not null and (v_next <= v_today or v_next > v_today + 730) then
    raise exception 'invalid_date' using errcode = '22023';
  end if;
  insert into report_cards (appointment_id, business_id, branch_id, note, next_on, created_by)
  values (a.id, a.business_id, a.branch_id, v_note, v_next, m.id)
  on conflict (appointment_id) do update set note = excluded.note, next_on = excluded.next_on,
    link_ends_at = now() + interval '30 days', updated_at = now()
  returning * into c;
  perform public.write_audit(a.business_id, a.branch_id, m.id, 'update', 'appointment', a.id,
    'Saved the report card for ' || coalesce(a.customer_name, 'guest'));
  return public.report_card_json(a.id);
end;
$$;
create function public.report_card_json(p_appointment uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('token', c.token, 'note', c.note, 'next_on', c.next_on, 'link_ends_at', c.link_ends_at, 'open', c.link_ends_at > now())
  from report_cards c where c.appointment_id = p_appointment
$$;
-- For the salon's screen: what is written, and the next date Saloqo suggests (the pet's own time, else the salon's).
create function public.report_card(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  a appointments;
  m members;
  v_days int;
begin
  select * into a from appointments where id = p_id;
  if a.id is null or a.pet_id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  m := public.booking_messenger(a);
  v_days := coalesce((select rebook_days from pets where id = a.pet_id), (public.pet_settings_of(a.business_id)).rebook_days);
  return coalesce(public.report_card_json(a.id), '{}'::jsonb)
      || jsonb_build_object('suggested_next_on', case when v_days > 0 then public.branch_today(a.branch_id) + v_days end);
end;
$$;
-- The page behind the link: the pet's name, the salon, the note and the next date. Never a phone, a price, a surname, a
-- warning or what the groomers wrote for themselves. Nothing when the link is wrong or over.
create function public.public_report_card(p_token text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('pet_name', t.name, 'visited_on', a.business_date, 'note', c.note, 'next_on', c.next_on,
           'language', coalesce(a.language, cu.language),
           'salon', jsonb_build_object('business_name', bu.name, 'branch_name', b.name, 'mode', b.mode, 'logo_path', b.logo_path,
             -- For Book Again.
             'slug', case when coalesce((b.settings ->> 'online_booking')::boolean, false) then b.booking_slug end))
  from report_cards c join appointments a on a.id = c.appointment_id join pets t on t.id = a.pet_id
  join branches b on b.id = c.branch_id join businesses bu on bu.id = c.business_id
  left join customers cu on cu.id = a.customer_id
  where p_token ~ '^[A-Za-z0-9_-]{24}$' and c.token = p_token and c.link_ends_at > now() and bu.closed_at is null
$$;
revoke all on function public.report_card_json(uuid) from public, anon, authenticated;
revoke all on function public.save_report_card(jsonb), public.report_card(uuid) from public, anon;
grant execute on function public.save_report_card(jsonb), public.report_card(uuid) to authenticated;
revoke all on function public.public_report_card(text) from public;
grant execute on function public.public_report_card(text) to anon, authenticated;
-- The ready-for-pick-up message carries the link.
select pg_temp.patch('public.booking_message(uuid)',
$o$    'pets', public.booking_pets(a),$o$,
$n$    'pets', public.booking_pets(a),
    'report_cards', (select jsonb_agg(public.report_card_json(x.id) || jsonb_build_object('id', x.id, 'pet_name', t.name) order by x.scheduled_at, x.id)
                     from appointments x join report_cards r on r.appointment_id = x.id join pets t on t.id = x.pet_id
                     where (x.id = a.id or x.group_id = a.group_id) and r.link_ends_at > now()),$n$);
