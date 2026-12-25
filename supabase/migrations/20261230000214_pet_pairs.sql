-- Release 6B-1, file 1 of 7: Bather And Groomer. What is saved, who reads it, and one list of who is busy when.
-- One booking can hold two people one after the other: the bather first, then the groomer (employee_id, as today).
-- Nothing here writes to an existing row. A booking or sale without a bather is read exactly as before.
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

-- ── Tables ──────────────────────────────────────────────────────────────────────────────────────────────────────────
-- The bath's part of a pet service: of its time and of its price (4000 = 40%). Both, or neither.
alter table public.services
  add column bath_time_bps int check (bath_time_bps between 500 and 9500),
  add column bath_price_bps int check (bath_price_bps between 500 and 9500),
  add constraint services_bath_both check ((bath_time_bps is null) = (bath_price_bps is null)),
  add constraint services_bath_pets check (bath_time_bps is null or for_pets);

alter table public.appointments
  -- No "references": a second link to employees would make the app that is live today unable to read the groomer's name
  -- with a booking. The functions below check the person, and employee_has_history keeps their record.
  add column bather_id uuid,
  add column bath_min int check (bath_min >= 5),               -- the first minutes of the booking, with the bather
  add column bather_any boolean not null default false,        -- Saloqo picked them: another may take over when it moves
  add column groomer_any boolean not null default false,
  add column bath_started_at timestamptz,
  add column bath_ended_at timestamptz,
  add column groom_started_at timestamptz,
  add constraint appointments_bath_both check ((bather_id is null) = (bath_min is null)),
  add constraint appointments_bath_part check (bath_min < duration_min),
  add constraint appointments_two_people check (bather_id <> employee_id);
create index appointments_bather on public.appointments (bather_id) where bather_id is not null;

-- The second person of a sale line: the bather's part of its price and commission. The line itself keeps the whole price
-- and the commission of both, so the groomer has the rest, and with it the last fils.
create table public.sale_line_shares (
  sale_line_id uuid primary key references public.sale_lines (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete cascade,
  employee_id uuid not null references public.employees (id),
  share_bps int not null check (share_bps between 1 and 9999),
  net_minor bigint not null check (net_minor >= 0),
  vat_minor bigint not null check (vat_minor >= 0),
  value_minor bigint check (value_minor >= 0),                 -- of a package or membership visit
  commission_bps int not null default 0,
  commission_minor bigint not null default 0,
  created_at timestamptz not null default now()
);
create index sale_line_shares_employee on public.sale_line_shares (employee_id);
create index sale_line_shares_business on public.sale_line_shares (business_id);

alter table public.sale_line_shares enable row level security;
revoke all on public.sale_line_shares from public, anon, authenticated;
grant select on public.sale_line_shares to authenticated;
-- Who reads the sale reads its shares; the bather their own.
create policy "sale readers and the bather read shares" on public.sale_line_shares for select to authenticated
  using (employee_id in (select public.my_employee_ids()) or sale_line_id in (select l.id from public.sale_lines l));
create trigger sale_line_shares_broadcast after insert or update or delete on public.sale_line_shares
  for each row execute function public.broadcast_change('business');

-- ── One line per person ─────────────────────────────────────────────────────────────────────────────────────────────
-- Every report and pay-out that counts per person reads this instead of sale_lines. Without a share: the line itself.
create view public.sale_line_people with (security_invoker = true) as
  select l.id as sale_line_id, l.sale_id, l.kind, l.service_id, l.pet_id, l.name_snapshot, l.qty, l.employee_id,
         l.net_minor - coalesce(x.net_minor, 0) as net_minor, l.vat_minor - coalesce(x.vat_minor, 0) as vat_minor,
         l.value_minor - coalesce(x.value_minor, 0) as value_minor, l.commission_bps,
         l.commission_minor - coalesce(x.commission_minor, 0) as commission_minor, l.returned_on, false as bather
  from public.sale_lines l left join public.sale_line_shares x on x.sale_line_id = l.id
  union all
  select l.id, l.sale_id, l.kind, l.service_id, l.pet_id, l.name_snapshot, l.qty, x.employee_id,
         x.net_minor, x.vat_minor, x.value_minor, x.commission_bps, x.commission_minor, l.returned_on, true
  from public.sale_line_shares x join public.sale_lines l on l.id = x.sale_line_id;
revoke all on public.sale_line_people from public, anon, authenticated;

-- ── A tip for two ───────────────────────────────────────────────────────────────────────────────────────────────────
-- tip_employee_id is the first person, as today; the bather's part is next to it, and the first person has the rest.
alter table public.sales
  add column tip_bather_id uuid references public.employees (id),
  add column tip_bather_minor bigint not null default 0,
  add constraint sales_tip_bather_both check ((tip_bather_id is null) = (tip_bather_minor = 0)),
  add constraint sales_tip_bather_part check (tip_bather_minor >= 0 and (tip_bather_minor = 0 or tip_bather_minor < tip_minor)),
  add constraint sales_tip_two_people check (tip_bather_id <> tip_employee_id);
create index sales_tip_bather on public.sales (tip_bather_id) where tip_bather_id is not null;
-- Of a tip given back, the part that comes off the bather's tip.
alter table public.refunds add column tip_bather_minor bigint not null default 0 check (tip_bather_minor >= 0),
  add constraint refunds_tip_bather_part check (tip_bather_minor <= tip_minor);
-- Every figure of tips per person reads these two. A tip for one person: that person and the whole tip.
create view public.sale_tip_people with (security_invoker = true) as
  select s.id as sale_id, s.branch_id, s.business_date, s.tip_employee_id, s.tip_minor - s.tip_bather_minor as tip_minor from public.sales s
  union all
  select s.id, s.branch_id, s.business_date, s.tip_bather_id, s.tip_bather_minor from public.sales s where s.tip_bather_id is not null;
create view public.refund_tip_people with (security_invoker = true) as
  select r.id as refund_id, r.branch_id, r.business_date, s.branch_id as sale_branch_id, s.tip_employee_id, r.tip_minor - r.tip_bather_minor as tip_minor
  from public.refunds r join public.sales s on s.id = r.sale_id
  union all
  select r.id, r.branch_id, r.business_date, s.branch_id, s.tip_bather_id, r.tip_bather_minor
  from public.refunds r join public.sales s on s.id = r.sale_id where s.tip_bather_id is not null;
revoke all on public.sale_tip_people, public.refund_tip_people from public, anon, authenticated;

-- ── Who is busy when ────────────────────────────────────────────────────────────────────────────────────────────────
-- One block per booking as today; two for a bather and a groomer. "who" counts one person once.
create view public.appointment_blocks with (security_invoker = true) as
  select a.id as appointment_id, a.business_id, a.branch_id, a.group_id, a.room_id, a.status, a.business_date, k.part,
         k.employee_id, k.starts_at, k.minutes, coalesce(h.travel_before_min, 0) as travel_before,
         coalesce(h.travel_after_min, 0) as travel_after,
         case when k.part <> 'all' then coalesce(k.employee_id, a.id)
              -- Several pets at one address are one visit by one person.
              when h.appointment_id is not null and a.group_id is not null then coalesce(k.employee_id, a.group_id)
              else a.id end as who
  from public.appointments a
  left join public.home_visits h on h.appointment_id = a.id
  cross join lateral (
    select 'all' as part, a.employee_id, a.scheduled_at as starts_at, a.duration_min as minutes where a.bath_min is null
    union all
    select 'bath', a.bather_id, a.scheduled_at, a.bath_min where a.bath_min is not null
    union all
    select 'groom', a.employee_id, a.scheduled_at + make_interval(mins => a.bath_min), a.duration_min - a.bath_min
    where a.bath_min is not null) k;
revoke all on public.appointment_blocks from public, anon, authenticated;

-- ── The bather sees their own work, as the groomer does ─────────────────────────────────────────────────────────────
alter policy "queue reads appointments" on public.appointments
  using ((branch_id in (select public.my_branch_ids()))
    and ((business_id in (select public.my_business_ids_at('viewQueue', 'yes')))
         or ((business_id in (select public.my_business_ids_at('viewQueue', 'own')))
             and (employee_id is null or employee_id in (select public.my_employee_ids())
                  or bather_id in (select public.my_employee_ids())))));
create or replace function public.my_pet_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  select a.pet_id from appointments a
  where a.pet_id is not null and a.business_id in (select public.my_business_ids_at('viewQueue', 'own'))
    and (a.employee_id in (select public.my_employee_ids()) or a.bather_id in (select public.my_employee_ids())
         or (a.employee_id is null and a.status in ('booked', 'waiting', 'in_progress')
             and a.branch_id in (select public.my_branch_ids())))
$$;
select pg_temp.patch('public.my_client_ids(uuid)',
$o$  select s.customer_id from sale_lines sl join sales s$o$,
$n$  select a.customer_id from appointments a join employees e on e.id = a.bather_id
  where e.member_id = p_member and a.customer_id is not null and a.status <> 'cancelled'
  union
  select s.customer_id from sale_line_people sl join sales s$n$);
-- Someone who only ever bathed has history too: never deleted or merged away as an empty record.
select pg_temp.patch('public.employee_has_history(uuid)',
$o$      or exists (select 1 from sale_lines where employee_id = p_id)$o$,
$n$      or exists (select 1 from sale_lines where employee_id = p_id)
      or exists (select 1 from appointments where bather_id = p_id)
      or exists (select 1 from sale_line_shares where employee_id = p_id)
      or exists (select 1 from sales where tip_bather_id = p_id)$n$);
-- Did this person do the line, or a part of it?
create function public.did_line(p_line uuid, p_member uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from sale_line_people q join employees e on e.id = q.employee_id
                 where q.sale_line_id = p_line and e.member_id = p_member)
$$;
revoke all on function public.did_line(uuid, uuid) from public, anon, authenticated;
select pg_temp.swap('public.client_card(uuid,uuid)',
$o$(v_all or sl.employee_id in (select e.id from employees e
                                                                        where e.member_id = m.id))$o$,
$n$(v_all or public.did_line(sl.id, m.id))$n$, 2);
select pg_temp.patch('public.client_card(uuid,uuid)',
$o$               or exists (select 1 from sale_lines sl join employees e on e.id = sl.employee_id
                          where sl.sale_id = s.id and e.member_id = m.id))$o$,
$n$               or exists (select 1 from sale_lines sl where sl.sale_id = s.id and public.did_line(sl.id, m.id)))$n$,
$o$        and (v_all or a.employee_id in (select e.id from employees e where e.member_id = m.id))), '[]'));$o$,
$n$        and (v_all or exists (select 1 from employees e where e.id in (a.employee_id, a.bather_id) and e.member_id = m.id))), '[]'));$n$);
select pg_temp.patch('public.pet_visits(uuid,uuid)',
$o$           string_agg(distinct e.full_name, ', ')$o$,
$n$           (select string_agg(distinct e.full_name, ', ') from sale_lines y join sale_line_people q on q.sale_line_id = y.id
            join employees e on e.id = q.employee_id
            where y.sale_id = s.id and y.pet_id = l.pet_id and y.kind = 'service' and (v_all or public.did_line(y.id, m.id)))$n$,
$o$ join pets t on t.id = l.pet_id left join employees e on e.id = l.employee_id$o$,
$n$ join pets t on t.id = l.pet_id$n$,
$o$(v_all or l.employee_id in (select x.id from employees x where x.member_id = m.id))$o$,
$n$(v_all or public.did_line(l.id, m.id))$n$);
select pg_temp.patch('public.tomorrow_bookings(uuid)',
$o$(v_all or a.employee_id in (select x.id from employees x where x.member_id = m.id))$o$,
$n$(v_all or exists (select 1 from employees x where x.id in (a.employee_id, a.bather_id) and x.member_id = m.id))$n$);
select pg_temp.patch('public.booking_messenger(public.appointments)',
$o$     and (a.employee_id is null or a.employee_id not in (select e.id from employees e where e.member_id = m.id)) then$o$,
$n$     and not exists (select 1 from employees e where e.id in (a.employee_id, a.bather_id) and e.member_id = m.id) then$n$);
select pg_temp.patch('public.receipt_links(uuid)',
$o$                          or e.id in (select employee_id from sale_lines where sale_id = s.id))) then$o$,
$n$                          or e.id in (select employee_id from sale_line_people where sale_id = s.id))) then$n$);
