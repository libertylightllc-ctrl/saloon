-- Alerts about the team (owner, 2 Jan 2027).
--   1. "Not in yet": on from the start, 15 minutes after the shift began; the owner may choose 5, 10, 15, 30 or 60 for each
--      branch, and it never comes before the branch's own "late" time. "Clocked in" and "Clocked out": off from the start.
--      Only for salons whose plan has Attendance.
--   2. "New device": a staff member signed in on a phone or computer the salon has not used before. On; in every plan.
--   3. For the owners, and the managers of that branch; each with switches of their own. Never the front desk or a stylist.
--   4. A job looks every 5 minutes. Everybody from that time stands in one alert, and there is at most one alert of a kind
--      in 15 minutes for each branch. Clocking in and signing in never wait for an alert, and never fail because of one.
--   5. These alerts are deleted after 14 days; a device 12 months after it was last used.
-- No salon's row is read or changed by this file.

-- ── What is kept ────────────────────────────────────────────────────────────────────────────────────────────────────
create table public.team_alert_prefs (
  member_id uuid primary key references public.members (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete cascade,
  not_in boolean not null default true,
  clocked_in boolean not null default false,
  clocked_out boolean not null default false,
  new_device boolean not null default true,
  -- The card "New: Alerts About Your Team" on Home was closed.
  told_at timestamptz,
  updated_at timestamptz not null default now()
);
create index team_alert_prefs_business_idx on public.team_alert_prefs (business_id);

-- Who was not in, for each shift: told once, and the time they came after all.
create table public.team_not_in (
  employee_id uuid not null references public.employees (id) on delete cascade,
  day date not null,
  business_id uuid not null references public.businesses (id) on delete cascade,
  branch_id uuid not null references public.branches (id) on delete cascade,
  created_at timestamptz not null default now(),
  came_at timestamptz,
  primary key (employee_id, day)
);
create index team_not_in_open_idx on public.team_not_in (created_at) where came_at is null;

-- Clock-ins and clock-outs for the next alert; only where somebody wants them. Once told, the time stays here for 2 days,
-- so that a corrected time brings no second alert.
create table public.team_alert_queue (
  attendance_id uuid not null references public.attendance (id) on delete cascade,
  kind text not null check (kind in ('in', 'out')),
  business_id uuid not null references public.businesses (id) on delete cascade,
  branch_id uuid not null references public.branches (id) on delete cascade,
  by_member uuid references public.members (id) on delete set null,
  created_at timestamptz not null default now(),
  told timestamptz,
  primary key (attendance_id, kind)
);
create index team_alert_queue_waiting_idx on public.team_alert_queue (branch_id, kind) where told is null;
create table public.team_alert_sent (
  branch_id uuid not null references public.branches (id) on delete cascade,
  kind text not null check (kind in ('in', 'out')),
  sent_at timestamptz not null,
  primary key (branch_id, kind)
);

-- The devices a salon's people signed in on. Only a scrambled form of a random number the app gave the device.
create table public.salon_devices (
  business_id uuid not null references public.businesses (id) on delete cascade,
  device text not null check (device ~ '^[0-9a-f]{64}$'),
  first_used_at timestamptz not null default now(),
  last_used_at timestamptz not null default now(),
  primary key (business_id, device)
);

-- From when on: who was signed in before brings no alert, and a salon made later needs no "New" card.
alter table public.platform_settings add column team_alerts_since timestamptz not null default now();

alter table public.team_alert_prefs enable row level security;
alter table public.team_not_in enable row level security;
alter table public.team_alert_queue enable row level security;
alter table public.team_alert_sent enable row level security;
alter table public.salon_devices enable row level security;
-- Nobody reads or writes them directly: only the functions below.
revoke all on table public.team_alert_prefs, public.team_not_in, public.team_alert_queue, public.team_alert_sent, public.salon_devices
  from public, anon, authenticated;

-- ── Who wants what ──────────────────────────────────────────────────────────────────────────────────────────────────
-- The owners, and the managers of this branch, who have this switch on (without a row: as from the start).
create function public.team_alert_people(p_business uuid, p_branch uuid, p_kind text) returns table (member_id uuid, role public.member_role)
language sql stable security definer set search_path = public as $$
  select m.id, m.role
  from members m left join team_alert_prefs p on p.member_id = m.id
  where m.business_id = p_business and m.active
    and (m.role = 'owner' or m.role = 'manager' and exists (select 1 from member_branches b where b.member_id = m.id and b.branch_id = p_branch))
    and case p_kind when 'not_in' then coalesce(p.not_in, true) when 'in' then coalesce(p.clocked_in, false)
                    when 'out' then coalesce(p.clocked_out, false) when 'device' then coalesce(p.new_device, true) else false end
$$;

-- Minutes after the start of a shift: the owner's choice, but never before the branch counts somebody as late.
create function public.not_in_after(p_branch uuid) returns int
language sql stable security definer set search_path = public as $$
  select greatest(coalesce((public.branch_setting(p_branch, 'not_in_after_min', '15'))::text::int, 15),
                  coalesce((public.branch_setting(p_branch, 'late_grace_min', '10'))::text::int, 10))
$$;

-- Does this branch use Clock In? (Many salons fill in shifts only for the booking page.)
create function public.clock_in_used(p_branch uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from attendance a where a.branch_id = p_branch and a.business_date > public.branch_today(p_branch) - 14)
$$;

-- ── The switches ────────────────────────────────────────────────────────────────────────────────────────────────────
create function public.team_alerts(p_branch uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  m members := public.require_member(p_branch, array['owner', 'manager']::member_role[]);
  p team_alert_prefs;
begin
  select * into p from team_alert_prefs x where x.member_id = m.id;
  return jsonb_build_object(
    'not_in', coalesce(p.not_in, true), 'clocked_in', coalesce(p.clocked_in, false),
    'clocked_out', coalesce(p.clocked_out, false), 'new_device', coalesce(p.new_device, true),
    'after_min', coalesce((public.branch_setting(p_branch, 'not_in_after_min', '15'))::text::int, 15),
    'late_min', coalesce((public.branch_setting(p_branch, 'late_grace_min', '10'))::text::int, 10),
    'attendance', public.plan_has(m.business_id, 'attendance'), 'clock_in_used', public.clock_in_used(p_branch),
    -- The card on Home: an owner, once, and only who was here before these alerts.
    'tell', m.role = 'owner' and p.told_at is null
            and m.created_at < (select s.team_alerts_since from platform_settings s where s.id));
end;
$$;

-- One switch, the minutes (owner only), or "I have seen the card".
create function public.save_team_alerts(p_branch uuid, p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  m members := public.require_member(p_branch, array['owner', 'manager']::member_role[]);
begin
  if p ? 'after_min' then
    if m.role <> 'owner' then
      raise exception 'not_allowed' using errcode = '42501';
    end if;
    if jsonb_typeof(p -> 'after_min') <> 'number' or (p ->> 'after_min') not in ('5', '10', '15', '30', '60') then
      raise exception 'invalid_setting' using errcode = '22023';
    end if;
    update branches set settings = settings || jsonb_build_object('not_in_after_min', (p ->> 'after_min')::int) where id = p_branch;
  end if;
  insert into team_alert_prefs as x (member_id, business_id, not_in, clocked_in, clocked_out, new_device, told_at)
  values (m.id, m.business_id, coalesce((p ->> 'not_in')::boolean, true), coalesce((p ->> 'clocked_in')::boolean, false),
          coalesce((p ->> 'clocked_out')::boolean, false), coalesce((p ->> 'new_device')::boolean, true),
          case when (p ->> 'told')::boolean then now() end)
  on conflict (member_id) do update set not_in = coalesce((p ->> 'not_in')::boolean, x.not_in),
    clocked_in = coalesce((p ->> 'clocked_in')::boolean, x.clocked_in), clocked_out = coalesce((p ->> 'clocked_out')::boolean, x.clocked_out),
    new_device = coalesce((p ->> 'new_device')::boolean, x.new_device),
    told_at = coalesce(x.told_at, excluded.told_at), updated_at = now();
  return public.team_alerts(p_branch);
end;
$$;

-- ── Clocking in and out: only a note for the job ────────────────────────────────────────────────────────────────────
-- Only what happens now is told: not an old day added by hand, and not a clock-out somebody forgot yesterday.
create function public.is_now(p_at timestamptz) returns boolean
language sql stable set search_path = public as $$
  select p_at between now() - interval '30 minutes' and now() + interval '5 minutes'
$$;

create function public.on_clock_for_alerts() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_kind text := case when tg_op = 'INSERT' then 'in' else 'out' end;
  v_at timestamptz := case when tg_op = 'INSERT' then new.clock_in else new.clock_out end;
begin
  -- Taken back before the job looked: nothing to tell.
  if tg_op = 'UPDATE' and new.clock_out is null then
    delete from team_alert_queue q where q.attendance_id = new.id and q.kind = 'out' and q.told is null;
  -- A corrected time is never news. One that still waits is told with the corrected time, or not at all if that is old.
  elsif tg_op = 'UPDATE' and old.clock_out is not null then
    if not public.is_now(v_at) then
      delete from team_alert_queue q where q.attendance_id = new.id and q.kind = 'out' and q.told is null;
    end if;
  elsif public.is_now(v_at) and not (tg_op = 'UPDATE' and new.no_clock_out) and public.plan_has(new.business_id, 'attendance')
        and exists (select 1 from public.team_alert_people(new.business_id, new.branch_id, v_kind)) then
    insert into team_alert_queue (attendance_id, kind, business_id, branch_id, by_member)
    values (new.id, v_kind, new.business_id, new.branch_id, case when v_kind = 'in' then new.clock_in_by else new.clock_out_by end)
    -- Told, taken back and set again: news only when they really worked on, more than 30 minutes longer.
    on conflict (attendance_id, kind) do update set by_member = excluded.by_member, created_at = now(), told = null
      where team_alert_queue.told is null or v_at > team_alert_queue.told + interval '30 minutes';
  end if;
  return null;
exception when others then
  -- Clocking in must work, whatever happens to an alert about it.
  return null;
end;
$$;
create trigger attendance_team_alerts_in after insert on public.attendance for each row execute function public.on_clock_for_alerts();
create trigger attendance_team_alerts_out after update of clock_out on public.attendance for each row
  when (old.clock_out is distinct from new.clock_out) execute function public.on_clock_for_alerts();

-- ── The job ─────────────────────────────────────────────────────────────────────────────────────────────────────────
-- One alert for one person: who, in the order of the clock, with the salon's own time zone beside the times.
create function public.tell_about_team(p_member uuid, p_business uuid, p_branch uuid, p_type text, p_people jsonb, p_key text, p_data jsonb default '{}') returns void
language sql security definer set search_path = public as $$
  insert into notifications (business_id, branch_id, member_id, type, title, body, data, entity_type, entity_id, dedupe_key)
  select p_business, p_branch, p_member, p_type,
         case when jsonb_array_length(p_people) = 1 then p_people -> 0 ->> 'name' else jsonb_array_length(p_people) || ' people' end
           || case p_type when 'staff_not_in' then ' not in yet' when 'staff_clocked_in' then ' clocked in' else ' clocked out' end,
         (select string_agg(x ->> 'name', ', ') from (select x from jsonb_array_elements(p_people) with ordinality y(x, n) order by n limit 3) z),
         p_data || jsonb_build_object('people', p_people, 'tz', public.branch_tz(p_branch), 'branch', (select b.name from branches b where b.id = p_branch)),
         'attendance', null, p_key
  on conflict (member_id, dedupe_key) do nothing
$$;

create function public.send_team_alerts(p_now timestamptz default now()) returns int
language plpgsql security definer set search_path = public as $$
declare
  b record;
  r record;
  v_people jsonb;
  v_day date;
  v_count int := 0;
begin
  -- 1. Came after all: a line under the alert in the bell. Nothing is sent to a phone again.
  for r in
    update team_not_in n set came_at = a.clock_in from attendance a
    where n.came_at is null and a.employee_id = n.employee_id
      -- A night shift: they may come after midnight, on the next date.
      and (a.business_date = n.day or a.clock_in between n.created_at and n.created_at + interval '12 hours')
    returning n.employee_id, n.branch_id, n.day, a.clock_in
  loop
    update notifications x set data = jsonb_set(x.data, '{people}', (
        select jsonb_agg(case when y.p ->> 'id' = r.employee_id::text then y.p || jsonb_build_object('came', r.clock_in) else y.p end order by y.n)
        from jsonb_array_elements(x.data -> 'people') with ordinality y(p, n)))
    where x.type = 'staff_not_in' and x.branch_id = r.branch_id and x.data ->> 'day' = r.day::text
      and x.data -> 'people' @> jsonb_build_array(jsonb_build_object('id', r.employee_id));
  end loop;

  -- 2. Not in yet: the shift began long enough ago, and not more than 2 hours before that (a job that stood still does not
  --    wake anybody in the evening). shift_at knows days off, leave, closed days, Special Hours and breaks.
  for b in
    select x.id, x.business_id, public.branch_tz(x.id) as tz, p_now at time zone public.branch_tz(x.id) as at, public.not_in_after(x.id) as after,
           exists (select 1 from (values (0), (1)) v(n) where (public.special_on(x.id, (p_now at time zone public.branch_tz(x.id))::date - v.n)).id is not null) as special
    from branches x join businesses s on s.id = x.business_id
    where s.closed_at is null and public.clock_in_used(x.id) and public.plan_has(x.business_id, 'attendance')
      and exists (select 1 from public.team_alert_people(x.business_id, x.id, 'not_in'))
  loop
    with late as (
      insert into team_not_in (employee_id, day, business_id, branch_id, created_at)
      select e.id, s.shift_start::date, b.business_id, b.id, p_now
      from (
        -- First the quick questions, so that only the few who could be missing are worked out: nobody who clocked in during
        -- the last 6 hours, and only who has a shift at this hour (leave and breaks can only begin it later), or Special Hours.
        select x.id from employees x left join members m on m.id = x.member_id
        where x.branch_id = b.id and x.active and m.active is distinct from false and m.role is distinct from 'owner'
          and not exists (select 1 from attendance a where a.employee_id = x.id and a.branch_id = b.id
                            and a.business_date >= b.at::date - 1 and a.clock_in > p_now - interval '6 hours')
          and (b.special or exists (
            select 1 from (values (b.at::date), (b.at::date - 1)) d(day), rosters h, public.shift_minutes(h.start_time, h.end_time) t
            where h.employee_id = x.id and h.weekday = extract(dow from d.day)::int
              and b.at >= d.day + make_interval(mins => t.from_min) and b.at < d.day + make_interval(mins => t.to_min)
              -- Came for this shift, or told already.
              and not exists (select 1 from attendance a where a.employee_id = x.id and a.business_date = d.day)
              and not exists (select 1 from team_not_in n where n.employee_id = x.id and n.day = d.day)))
        offset 0
      ) e cross join lateral public.shift_at(e.id, b.at) s
      where b.at >= s.shift_start + make_interval(mins => b.after) and b.at < s.shift_end
        and b.at < s.shift_start + make_interval(mins => b.after + 120)
        -- By the shift, not by the date: a night shift goes on after midnight.
        and not exists (select 1 from attendance a where a.employee_id = e.id
                          and (a.business_date = s.shift_start::date or a.clock_in > (s.shift_start at time zone b.tz) - interval '6 hours'))
      on conflict (employee_id, day) do nothing
      returning employee_id
    )
    select jsonb_agg(jsonb_build_object('id', e.id, 'name', e.full_name, 'member', e.member_id,
                                        'at', s.shift_start at time zone b.tz) order by s.shift_start, e.full_name)
           , min(s.shift_start)::date
    into v_people, v_day from late l join employees e on e.id = l.employee_id cross join lateral public.shift_at(e.id, b.at) s;
    if v_people is not null then
      v_count := v_count + public.tell_team(b.business_id, b.id, 'not_in', v_people, p_now, jsonb_build_object('day', v_day));
    end if;
  end loop;

  -- 3. Clocked in, clocked out: at most one alert of a kind in 15 minutes for a branch.
  for b in
    select q.branch_id, q.business_id, q.kind from team_alert_queue q
    where q.told is null and not exists (select 1 from team_alert_sent s where s.branch_id = q.branch_id and s.kind = q.kind and s.sent_at > p_now - interval '14 minutes 30 seconds')
    group by 1, 2, 3
  loop
    with gone as (
      update team_alert_queue q set told = coalesce(case when b.kind = 'in' then a.clock_in else a.clock_out end, p_now)
      from attendance a where a.id = q.attendance_id and q.branch_id = b.branch_id and q.kind = b.kind and q.told is null
      returning q.attendance_id, q.by_member)
    select jsonb_agg(jsonb_build_object('id', e.id, 'name', e.full_name, 'member', e.member_id, 'by', g.by_member,
                       'at', case when b.kind = 'in' then a.clock_in else a.clock_out end)
                     || case when b.kind = 'in' then case when a.late then jsonb_build_object('late', a.late_minutes) else '{}' end
                        else jsonb_build_object('worked', greatest(0, floor(extract(epoch from a.clock_out - a.clock_in) / 60
                               - coalesce((select sum(extract(epoch from coalesce(k.ended_at, a.clock_out) - k.started_at)) / 60 from attendance_breaks k where k.attendance_id = a.id), 0)))::int) end
                     order by case when b.kind = 'in' then a.clock_in else a.clock_out end, e.full_name)
    into v_people from gone g join attendance a on a.id = g.attendance_id join employees e on e.id = a.employee_id
    where b.kind = 'in' or a.clock_out is not null;
    if v_people is not null then
      v_count := v_count + public.tell_team(b.business_id, b.branch_id, b.kind, v_people, p_now, '{}');
      insert into team_alert_sent (branch_id, kind, sent_at) values (b.branch_id, b.kind, p_now)
      on conflict (branch_id, kind) do update set sent_at = excluded.sent_at;
    end if;
  end loop;
  return v_count;
end;
$$;

-- To everybody who wants this kind: never about themselves, and never what they recorded themselves. About a manager (or an
-- owner who clocks in) only the owners hear.
create function public.tell_team(p_business uuid, p_branch uuid, p_kind text, p_people jsonb, p_now timestamptz, p_data jsonb) returns int
language plpgsql security definer set search_path = public as $$
declare
  w record;
  v_mine jsonb;
  v_count int := 0;
begin
  for w in select * from public.team_alert_people(p_business, p_branch, p_kind) loop
    select jsonb_agg(y.p - 'member' - 'by' order by y.n) into v_mine
    from jsonb_array_elements(p_people) with ordinality y(p, n)
    where y.p ->> 'member' is distinct from w.member_id::text and y.p ->> 'by' is distinct from w.member_id::text
      and (w.role = 'owner' or not exists (select 1 from members m where m.id = (y.p ->> 'member')::uuid and m.role in ('owner', 'manager')));
    if v_mine is not null then
      perform public.tell_about_team(w.member_id, p_business, p_branch,
        case p_kind when 'not_in' then 'staff_not_in' when 'in' then 'staff_clocked_in' else 'staff_clocked_out' end, v_mine,
        'team:' || p_kind || ':' || p_branch || ':' || floor(extract(epoch from p_now)), p_data);
      v_count := v_count + 1;
    end if;
  end loop;
  return v_count;
end;
$$;

-- ── A new device ────────────────────────────────────────────────────────────────────────────────────────────────────
-- The app says, after a sign-in and when it opens, which device this is. Returns nothing that helps a stranger.
create function public.device_used(p_branch uuid, p_device text, p_label text default null) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare
  m members;
  e employees;
  w record;
  v_hash text;
  v_new boolean;
  v_signed_in timestamptz;
  v_branch uuid;
  v_label text := case when p_label ~ '^[A-Za-z0-9 .·()-]{1,40}$' then p_label end;
begin
  if p_device is null or p_device !~ '^[0-9a-f-]{32,40}$' or not public.can_use_branch(p_branch) then
    return;
  end if;
  select x.* into m from members x join branches b on b.id = p_branch and b.business_id = x.business_id where x.user_id = auth.uid() and x.active;
  if m.id is null then
    return;
  end if;
  v_hash := encode(extensions.digest(p_device, 'sha256'), 'hex');
  insert into salon_devices as d (business_id, device) values (m.business_id, v_hash)
  on conflict (business_id, device) do update set last_used_at = now() where d.last_used_at < now() - interval '1 day'
  returning d.first_used_at = d.last_used_at and d.first_used_at = now() into v_new;
  -- An owner's own new device: no alert here (an email about it comes with a later update).
  if not coalesce(v_new, false) or m.role = 'owner' then
    return;
  end if;
  -- Signed in before these alerts existed: noted, and that is all.
  select s.created_at into v_signed_in from auth.sessions s where s.id = nullif(auth.jwt() ->> 'session_id', '')::uuid and s.user_id = auth.uid();
  if coalesce(v_signed_in, now()) < (select s.team_alerts_since from platform_settings s where s.id) then
    return;
  end if;
  -- A browser that forgets everything would bring one each time: at most 3 in a day for one person.
  if (select count(distinct n.dedupe_key) from notifications n where n.business_id = m.business_id and n.type = 'staff_new_device'
        and n.data ->> 'who' = m.id::text and n.created_at > now() - interval '1 day') >= 3 then
    return;
  end if;
  select x.* into e from employees x where x.member_id = m.id limit 1;
  for v_branch in select b.branch_id from member_branches b where b.member_id = m.id union select p_branch loop
    for w in select * from public.team_alert_people(m.business_id, v_branch, 'device') p
             -- About a manager only the owners hear.
             where p.member_id <> m.id and (p.role = 'owner' or m.role <> 'manager') loop
      insert into notifications (business_id, branch_id, member_id, type, title, body, data, entity_type, entity_id, dedupe_key)
      values (m.business_id, p_branch, w.member_id, 'staff_new_device', m.display_name || ' signed in on a new device', coalesce(v_label, 'Another device'),
              jsonb_build_object('name', m.display_name, 'who', m.id, 'device', v_label, 'at', now(), 'tz', public.branch_tz(p_branch)),
              case when e.id is null then 'team' else 'employee' end, e.id, 'device:' || m.id || ':' || left(v_hash, 16))
      on conflict (member_id, dedupe_key) do nothing;
    end loop;
  end loop;
end;
$$;

-- ── The plan, the rights, the clean-up ──────────────────────────────────────────────────────────────────────────────
-- Should the plan change between the clock-in and the alert.
do $$
declare
  was text := pg_get_functiondef('public.skip_locked_alert()'::regprocedure);
  old text := $o$when 'missed_clock_out' then 'attendance'$o$;
begin
  if (length(was) - length(replace(was, old, ''))) / length(old) <> 1 then
    raise exception 'skip_locked_alert is not as expected';
  end if;
  execute replace(was, old, old || $n$ when 'staff_not_in' then 'attendance' when 'staff_clocked_in' then 'attendance'
    when 'staff_clocked_out' then 'attendance'$n$);
end $$;

revoke execute on function public.team_alert_people(uuid, uuid, text), public.not_in_after(uuid), public.clock_in_used(uuid), public.is_now(timestamptz), public.on_clock_for_alerts(),
  public.tell_about_team(uuid, uuid, uuid, text, jsonb, text, jsonb), public.tell_team(uuid, uuid, text, jsonb, timestamptz, jsonb),
  public.send_team_alerts(timestamptz), public.team_alerts(uuid), public.save_team_alerts(uuid, jsonb), public.device_used(uuid, text, text)
  from public, anon, authenticated;
grant execute on function public.team_alerts(uuid), public.save_team_alerts(uuid, jsonb), public.device_used(uuid, text, text) to authenticated;

select cron.schedule('team-alerts', '*/5 * * * *', 'select public.send_team_alerts()');
select cron.schedule('team-alerts-clean-up', '50 3 * * *', $$
  delete from public.notifications where type in ('staff_not_in', 'staff_clocked_in', 'staff_clocked_out', 'staff_new_device') and created_at < now() - interval '14 days';
  delete from public.team_not_in where created_at < now() - interval '14 days';
  delete from public.team_alert_queue where created_at < now() - interval '2 days';
  delete from public.salon_devices where last_used_at < now() - interval '12 months'$$);
