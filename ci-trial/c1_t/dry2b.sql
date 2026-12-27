begin;
set local transaction_timeout = '70s';
set local statement_timeout = '30s';
set local lock_timeout = '1s';
create function pg_temp.rc(j jsonb) returns text language sql as $p$ select regexp_replace(regexp_replace((j #- '{sale,branches}')::text, '"id": "[0-9a-f-]{36}",? ?', '', 'g'), '"option_of": null,? ?', '', 'g') $p$;
create function pg_temp.look() returns table(k text, v text) language plpgsql as $look$
declare b record; e uuid; d int; s int; svs uuid[]; o jsonb := '{}'; x text; r record; old text := current_setting('request.jwt.claims', true); msg text; pp jsonb; mo text;
begin
  for b in select br.*, bu.name bn from branches br join businesses bu on bu.id=br.business_id where br.booking_slug is not null and (br.settings->>'online_booking')::boolean and false order by br.id loop
    o := o || jsonb_build_object('page '||b.id, public.public_booking_page(b.booking_slug)::text);
    if b.mode::text <> 'pets' then
      for s in 1..3 loop
        select case s when 1 then array_agg(id) filter (where n=1) when 2 then array_agg(id) filter (where m=1) else array_agg(id) filter (where n in (1,2)) end into svs from (select id, row_number() over (order by duration_min, id) n, row_number() over (order by duration_min desc, id) m from services where business_id=b.business_id and status='active' and not for_pets and place in ('both','salon')) q;
        foreach e in array array[null::uuid] || array(select id from employees where branch_id=b.id and active order by id limit 5) loop
          continue when s = 3 and e is not null;
          for d in 0..32 loop
            continue when not (s = 1 and e is null) and d not in (0,1,2,5,9,14,30,31);
            select string_agg(t.slot||'='||t.starts_at, ' ' order by t.starts_at) into x from public.public_booking_slots(b.booking_slug, public.branch_today(b.id)+d, svs, e, false) t;
            o := o || jsonb_build_object(format('times %s %s %s %s', b.id, s, e, d), coalesce(x,'none'));
          end loop;
        end loop;
      end loop;
    else
      select jsonb_agg(jsonb_build_object('service_ids', jsonb_build_array(id), 'size', 'small') order by n) into pp from (select id, row_number() over (order by duration_min desc, id) n from services where business_id=b.business_id and status='active' and for_pets limit 2) q;
      foreach e in array array[null::uuid] || array(select id from employees where branch_id=b.id and active order by id limit 5) loop
        for s in 1..2 loop for d in 0..32 loop
          continue when not (s = 1 and e is null) and d not in (0,1,2,5,9,14,30,31);
          select string_agg(t.slot||'='||t.starts_at, ' ' order by t.starts_at) into x from public.public_pet_slots(jsonb_build_object('slug', b.booking_slug, 'date', public.branch_today(b.id)+d, 'employee_id', e, 'how', case s when 1 then 'after' else 'together' end, 'pets', case s when 1 then jsonb_build_array(pp->0) else pp end)) t;
          o := o || jsonb_build_object(format('pet times %s %s %s %s', b.id, s, e, d), coalesce(x,'none'));
        end loop; end loop;
      end loop;
    end if;
  end loop;
  o := o || coalesce((select jsonb_object_agg('days '||br.id, public.open_dates(br.id)::text) from branches br),'{}') || coalesce((select jsonb_object_agg('features '||bu.id, public.plan_features_used(bu.id)::text) from businesses bu),'{}')
    || coalesce((select jsonb_object_agg('customer page '||a.id, public.public_booking(a.booking_token)::text) from appointments a where a.booking_token is not null),'{}')
    || coalesce((select jsonb_object_agg('receipt '||sa.id, pg_temp.rc(public.public_receipt(sa.receipt_token))) from sales sa where sa.receipt_token is not null),'{}');
  for r in select id, booking_token from appointments where status='booked' and scheduled_at > now() and booking_token is not null loop
    for d in 0..14 loop
      select string_agg(t.slot, ' ' order by t.starts_at) into x from public.public_booking_move_slots(r.booking_token, (now()+make_interval(days=>d))::date) t; o := o || jsonb_build_object(format('move %s %s', r.id, d), coalesce(x,'none'));
    end loop;
  end loop;
  begin
    for r in select br.id, (select m.user_id from members m where m.business_id=br.business_id and m.role='owner' limit 1) u from branches br loop
      perform set_config('request.jwt.claims', json_build_object('sub', r.u, 'role','authenticated')::text, true);
      begin o := o || jsonb_build_object('home '||r.id, public.dashboard_today(r.id)::text); exception when others then o := o || jsonb_build_object('home '||r.id, sqlerrm); end;
      foreach mo in array array['2026-10','2026-11','2026-12'] loop
        begin select string_agg(t::text, ';' order by t::text) into x from public.report_staff(r.id, mo) t; exception when others then x := sqlerrm; end; o := o || jsonb_build_object(format('team %s %s', r.id, mo), coalesce(x,'none'));
        begin x := public.report_monthly(r.id, mo)::text; exception when others then x := sqlerrm; end; o := o || jsonb_build_object(format('month %s %s', r.id, mo), x);
      end loop;
      begin select string_agg(t::text, ';' order by t.id) into x from public.tomorrow_bookings(r.id) t; exception when others then x := sqlerrm; end; o := o || jsonb_build_object('tomorrow '||r.id, coalesce(x,'none'));
      begin x := public.home_visits_on(r.id)::text; exception when others then x := sqlerrm; end; o := o || jsonb_build_object('visits '||r.id, coalesce(x,'none'));
      for b in select id from appointments where branch_id=r.id loop
        begin x := (public.booking_message(b.id) - array['approval','booking_link'])::text; exception when others then x := sqlerrm; end; o := o || jsonb_build_object('message '||b.id, coalesce(x,'none'));
      end loop;
    end loop;
    raise exception 'undo the look';
  exception when others then msg := sqlerrm; end;
  perform set_config('request.jwt.claims', coalesce(old,''), true);
  if msg <> 'undo the look' then raise exception 'look: %', msg; end if;
  return query select e.key, e.value from jsonb_each_text(o) e;
end $look$;
create temp table _w as select clock_timestamp() w0; create temp table _l as select * from pg_temp.look(); create temp table _w1 as select clock_timestamp() w1;
create temp table _x as select * from public.export_files();
set local statement_timeout = '10s';
do $busy$ begin
  if (select max(version) from supabase_migrations.schema_migrations) <> '20261231000239' then raise exception 'not the start expected'; end if;
  if exists (select 1 from pg_locks l join pg_class c on c.oid=l.relation where c.relnamespace='public'::regnamespace and l.pid <> pg_backend_pid()) then raise exception 'SOMEONE IS USING A TABLE: nothing started'; end if;
end $busy$;
create temp table _clock as select clock_timestamp() as t0;

-- Release 7 C-1: Customer Flags and the Cancellation Policy (the owner's plan, 27 Dec 2026). Every plan.
--   Flags: the owner or a manager marks a customer "Deposit Required" or "Blocked From Online Booking", with a reason. The
--   front desk sees the flag, not the reason. Nothing ends by itself; the history keeps both steps.
--   A blocked customer's online booking (one person, a group, pets) or waitlist entry is refused with the same answer as
--   "too many bookings", and only after everything else about it was right, so the answer tells nobody that a person is blocked.
--   Bookings already made stay, and the team can always book.
--   Policy: the salon's own words, in the languages it chooses. Online, the customer ticks them; the booking keeps which words
--   and when. A booking by the team keeps which words counted that day, without a tick.
-- No row is changed, and nothing changes for a salon until it sets a flag or switches the policy on.

-- Changes a few lines of long functions that are already live: (function, old text, new text, old, new, ...). It stops the
-- migration if an old text is not there exactly once, so the change is seen here line by line and never made to a
-- different version.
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
  -- A function that gives one more column has to be made again; who may call it is set again below.
  if v_def like '%/* one more column */%' then
    execute 'drop function ' || p_fn::regprocedure;
  end if;
  execute v_def;
end;
$patch$;

-- ── 1. Customer flags ───────────────────────────────────────────────────────────────────────────────────────────────
create table public.customer_flags (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  customer_id uuid not null references public.customers (id) on delete cascade,
  kind text not null check (kind in ('deposit', 'blocked')),
  reason text not null check (char_length(btrim(reason)) between 3 and 200),
  set_by uuid references public.members (id) on delete set null,
  set_at timestamptz not null default now(),
  unique (customer_id, kind)
);
create index customer_flags_business on public.customer_flags (business_id);
alter table public.customer_flags enable row level security;
revoke all on public.customer_flags from public, anon, authenticated;
grant select on public.customer_flags to authenticated;
-- The reason is for the owner and managers; the front desk asks customer_flags_of, which leaves it out.
create policy "owner and managers read flags" on public.customer_flags for select to authenticated
  using (business_id in (select public.my_business_ids(array['owner', 'manager']::member_role[])));
create trigger customer_flags_broadcast after insert or update or delete on public.customer_flags
  for each row execute function public.broadcast_change('business');

create function public.set_customer_flag(p_branch uuid, p_customer uuid, p_kind text, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare
  m members := public.require_member(p_branch, array['owner', 'manager']::member_role[]);
  v_reason text := btrim(coalesce(p_reason, ''));
  c customers;
begin
  perform public.require_plan(m.business_id);
  if p_kind is null or p_kind not in ('deposit', 'blocked') then
    raise exception 'invalid_input' using errcode = '22023';
  end if;
  if char_length(v_reason) < 3 then
    raise exception 'reason_required' using errcode = '22023';
  end if;
  if char_length(v_reason) > 200 then
    raise exception 'too_long' using errcode = '22023';
  end if;
  select * into c from customers where id = p_customer and business_id = m.business_id and merged_into is null and deleted_at is null for update;
  if c.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  insert into customer_flags (business_id, customer_id, kind, reason, set_by) values (m.business_id, c.id, p_kind, v_reason, m.id)
  on conflict (customer_id, kind) do update set reason = excluded.reason, set_by = excluded.set_by, set_at = now();
  perform public.write_audit(m.business_id, p_branch, m.id, 'create', 'customer_flag', c.id,
    case p_kind when 'blocked' then 'Blocked from online booking: ' else 'Deposit required: ' end || c.name || ' (' || v_reason || ')',
    null, jsonb_build_object('kind', p_kind, 'reason', v_reason));
end;
$$;

create function public.drop_customer_flag(p_branch uuid, p_customer uuid, p_kind text) returns void
language plpgsql security definer set search_path = public as $$
declare
  m members := public.require_member(p_branch, array['owner', 'manager']::member_role[]);
  f customer_flags;
begin
  perform public.require_plan(m.business_id);
  delete from customer_flags where customer_id = p_customer and business_id = m.business_id and kind = p_kind returning * into f;
  if f.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  perform public.write_audit(m.business_id, p_branch, m.id, 'delete', 'customer_flag', p_customer,
    case p_kind when 'blocked' then 'No longer blocked from online booking: ' else 'Deposit no longer required: ' end
      || (select name from customers where id = p_customer),
    jsonb_build_object('kind', f.kind, 'reason', f.reason, 'set_at', f.set_at));
end;
$$;

-- The flags of the customers on a screen, for who keeps the customer book; the reason and who set it only for the owner and managers.
create function public.customer_flags_of(p_branch uuid, p_ids uuid[]) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  m members := public.require_can(p_branch, 'manageCustomers');
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object('customer_id', f.customer_id, 'kind', f.kind, 'set_at', f.set_at)
             || case when m.role in ('owner', 'manager')
                     then jsonb_build_object('reason', f.reason, 'set_by', (select display_name from members where id = f.set_by)) else '{}'::jsonb end
             order by f.customer_id, f.kind)
    from customer_flags f where f.business_id = m.business_id and f.customer_id = any (p_ids)), '[]'::jsonb);
end;
$$;

-- By phone number, as an online booking finds its customer: the last nine digits, in this business only.
create function public.phone_flag(p_business uuid, p_phone text, p_kind text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from customer_flags f join customers c on c.id = f.customer_id
    where f.business_id = p_business and f.kind = p_kind and c.merged_into is null and c.deleted_at is null
      and right(regexp_replace(coalesce(c.phone, ''), '\D', '', 'g'), 9) = right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 9));
$$;

-- The new answers are only for a page that has words for them: it sends "page". One that was open before this release, or is
-- not updated yet, gets an answer it knows in all 7 languages: "Online booking is not available at this salon right now."
create function public.page_answer(p jsonb, p_code text) returns text
language sql immutable set search_path = public as $$
  select case when p ? 'page' then p_code else 'booking_unavailable' end
$$;

-- The last step of everything a customer sends from the booking page. One answer for "blocked" and for "too many bookings".
create function public.online_or_call(p_business uuid, p_phone text, p_many boolean, p jsonb) returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if p_many or public.phone_flag(p_business, p_phone, 'blocked') then
    raise exception using message = public.page_answer(p, 'please_call'), errcode = '22023';
  end if;
end;
$$;

-- ── 2. The cancellation policy ──────────────────────────────────────────────────────────────────────────────────────
-- Each version once, however many bookings keep it. A version is never changed: other words are another row.
create table public.booking_policies (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  branch_id uuid not null references public.branches (id) on delete cascade,
  language text not null check (language in ('en', 'ar', 'hi', 'ur', 'es', 'fr', 'pt')),
  words text not null check (char_length(words) between 10 and 1000),
  active boolean not null default true,                    -- the words that count now, while the policy is on
  created_by uuid references public.members (id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index booking_policies_words on public.booking_policies (branch_id, language, md5(words));
create unique index booking_policies_now on public.booking_policies (branch_id, language) where active;
create index booking_policies_business on public.booking_policies (business_id);
alter table public.booking_policies enable row level security;
revoke all on public.booking_policies from public, anon, authenticated;
grant select on public.booking_policies to authenticated;
create policy "members read the policy" on public.booking_policies for select to authenticated
  using (branch_id in (select public.my_branch_ids()));

alter table public.booking_rules add column policy_on boolean not null default false;
alter table public.appointments
  add column policy_id uuid references public.booking_policies (id),   -- the words that count for this booking
  add column policy_at timestamptz,                                    -- when the customer ticked them; none for a booking by the team
  add constraint appointments_policy_ticked check (policy_at is null or policy_id is not null);
create index appointments_policy on public.appointments (policy_id) where policy_id is not null;

-- The words for a language; without it English, or the first there is. None while the policy is off.
create function public.policy_for(p_branch uuid, p_language text) returns uuid
language sql stable security definer set search_path = public as $$
  select p.id from booking_policies p join booking_rules r on r.branch_id = p.branch_id
  where p.branch_id = p_branch and p.active and r.policy_on
  order by p.language is not distinct from p_language desc, p.language = 'en' desc, p.language limit 1
$$;

-- A booking from the page: the words the customer ticked have to be the ones that count now. Kept for the rows of this booking.
create function public.policy_ticked(p_branch uuid, p jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not coalesce((select policy_on from booking_rules where branch_id = p_branch), false) then
    perform set_config('saloqo.policy', '', true);
    return;
  end if;
  if nullif(btrim(p ->> 'policy'), '') is null then
    raise exception using message = public.page_answer(p, 'policy_required'), errcode = '22023';
  end if;
  if not exists (select 1 from booking_policies where branch_id = p_branch and active and id::text = p ->> 'policy') then
    raise exception 'policy_changed' using errcode = '22023';
  end if;
  perform set_config('saloqo.policy', p ->> 'policy', true);
end;
$$;

create function public.keep_policy() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.source = 'walk_in' or new.status <> 'booked' or new.import_id is not null then
    return new;
  end if;
  if new.source = 'app' then
    new.policy_id := nullif(current_setting('saloqo.policy', true), '')::uuid;
    new.policy_at := case when new.policy_id is not null then now() end;
  else
    new.policy_id := public.policy_for(new.branch_id, coalesce(new.language, (select language from customers where id = new.customer_id)));
  end if;
  return new;
end;
$$;
create trigger appointments_policy_kept before insert on public.appointments for each row execute function public.keep_policy();

select pg_temp.patch('public.book_rules_json(uuid)',
  $o$'waitlist', r.waitlist_on and public.plan_has(r.business_id, 'waitlist'))
$o$, $n$'waitlist', r.waitlist_on and public.plan_has(r.business_id, 'waitlist'))
                     || case when r.policy_on then jsonb_build_object('policy', (select jsonb_agg(jsonb_build_object('id', p.id, 'language', p.language,
                          'words', p.words) order by p.language = 'en' desc, p.language) from booking_policies p where p.branch_id = r.branch_id and p.active))
                        else '{}'::jsonb end
$n$);

-- Booking Rules: the switch, and the words by language ("policy": {"en": "…", "ar": "…"}; left out, the words stay as they are).
-- Switched off, the words are kept for the next time, and bookings already made keep theirs.
create function public.save_policy(p_branch uuid, p_member uuid, p_business uuid, p_words jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  x record;
begin
  if jsonb_typeof(p_words) <> 'object' then
    raise exception 'invalid_input' using errcode = '22023';
  end if;
  for x in select key, btrim(value) as words from jsonb_each_text(p_words) loop
    if x.key not in ('en', 'ar', 'hi', 'ur', 'es', 'fr', 'pt') then
      raise exception 'invalid_input' using errcode = '22023';
    end if;
    if char_length(coalesce(x.words, '')) between 1 and 9 then
      raise exception 'policy_short' using errcode = '22023';
    end if;
    if char_length(x.words) > 1000 then
      raise exception 'too_long' using errcode = '22023';
    end if;
  end loop;
  update booking_policies p set active = false
  where p.branch_id = p_branch and p.active and p.words is distinct from btrim(p_words ->> p.language);
  insert into booking_policies (business_id, branch_id, language, words, created_by)
  select p_business, p_branch, key, btrim(value), p_member from jsonb_each_text(p_words) where btrim(coalesce(value, '')) <> ''
  on conflict (branch_id, language, md5(words)) do update set active = true where not booking_policies.active;
end;
$$;
create function public.policy_words(p_branch uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_object_agg(language, words), '{}') from booking_policies where branch_id = p_branch and active
$$;

select pg_temp.patch('public.save_booking_rules(uuid,jsonb)',
  $o$  n booking_rules;
begin$o$, $n$  n booking_rules;
  v_words jsonb := public.policy_words(p_branch);
begin$n$,
  $o$  insert into booking_rules (branch_id, business_id, min_notice_min, days_ahead, approve_first, answer_hours, waitlist_on, groups_on)$o$,
  $n$  if p ? 'policy' then
    perform public.save_policy(p_branch, m.id, m.business_id, p -> 'policy');
  end if;
  if coalesce((p ->> 'policy_on')::boolean, o.policy_on, false) and public.policy_words(p_branch) = '{}' then
    raise exception 'policy_words_required' using errcode = '22023';
  end if;
  insert into booking_rules (branch_id, business_id, min_notice_min, days_ahead, approve_first, answer_hours, waitlist_on, groups_on, policy_on)$n$,
  $o$coalesce((p ->> 'groups_on')::boolean, o.groups_on, false))$o$,
  $n$coalesce((p ->> 'groups_on')::boolean, o.groups_on, false),
          coalesce((p ->> 'policy_on')::boolean, o.policy_on, false))$n$,
  $o$groups_on = excluded.groups_on, updated_at$o$, $n$groups_on = excluded.groups_on, policy_on = excluded.policy_on, updated_at$n$,
  $o$to_jsonb(o) - array['branch_id', 'business_id', 'updated_at'] end,$o$,
  $n$(to_jsonb(o) - array['branch_id', 'business_id', 'updated_at']) || jsonb_build_object('policy', v_words) end,$n$,
  $o$to_jsonb(n) - array['branch_id', 'business_id', 'updated_at']);$o$,
  $n$(to_jsonb(n) - array['branch_id', 'business_id', 'updated_at']) || jsonb_build_object('policy', public.policy_words(p_branch)));$n$);

-- The customer's private link (one booking, pets or a group) shows the words that count for it.
select pg_temp.patch('public.public_booking(text)',
  $o$    || case when a.approval is not null then$o$,
  $n$    || coalesce((select jsonb_build_object('policy', jsonb_build_object('language', p.language, 'words', p.words, 'ticked_at', a.policy_at))
                 from booking_policies p where p.id = a.policy_id), '{}'::jsonb)
    || case when a.approval is not null then$n$);

-- ── 3. The booking page: the tick, and "please call" ────────────────────────────────────────────────────────────────
select pg_temp.patch('public.public_book(jsonb)',
  $o$  v_len int;
$o$, $n$  v_len int;
  v_many boolean := false;
$n$,
  $o$  perform 1 from branches where id = b.id for update;
$o$, $n$  perform 1 from branches where id = b.id for update;
  perform public.policy_ticked(b.id, p);
$n$,
  $o$    raise exception 'too_many_bookings' using errcode = '22023';$o$, $n$    v_many := true;   -- said at the very end, with "blocked"$n$,
  $o$  return jsonb_build_object('token', v_token,$o$, $n$  perform public.online_or_call(b.business_id, v_phone, v_many, p);
  return jsonb_build_object('token', v_token,$n$);
select pg_temp.patch('public.public_book_guests(jsonb)',
  $o$  v_rooms uuid[];
$o$, $n$  v_rooms uuid[];
  v_many boolean := false;
$n$,
  $o$  perform 1 from branches where id = b.id for update;
$o$, $n$  perform 1 from branches where id = b.id for update;
  perform public.policy_ticked(b.id, p);
$n$,
  $o$    raise exception 'too_many_bookings' using errcode = '22023';$o$, $n$    v_many := true;   -- said at the very end, with "blocked"$n$,
  $o$  return jsonb_build_object('token', g.token,$o$, $n$  perform public.online_or_call(b.business_id, v_phone, v_many, p);
  return jsonb_build_object('token', g.token,$n$);
select pg_temp.patch('public.public_book_pets(jsonb)',
  $o$  v_lengths int[];
$o$, $n$  v_lengths int[];
  v_many boolean := false;
$n$,
  $o$  perform 1 from branches where id = b.id for update;
$o$, $n$  perform 1 from branches where id = b.id for update;
  perform public.policy_ticked(b.id, p);
$n$,
  $o$    raise exception 'too_many_bookings' using errcode = '22023';$o$, $n$    v_many := true;   -- said at the very end, with "blocked"$n$,
  $o$  return jsonb_build_object('token', coalesce(g.token, v_token),$o$, $n$  perform public.online_or_call(b.business_id, v_phone, v_many, p);
  return jsonb_build_object('token', coalesce(g.token, v_token),$n$);
select pg_temp.patch('public.public_waitlist_join(jsonb)',
  $o$  w waitlist;
begin$o$, $n$  w waitlist;
  v_many boolean := false;
begin$n$,
  $o$    raise exception 'too_many_bookings' using errcode = '22023';$o$, $n$    v_many := true;   -- said at the very end, with "blocked"$n$,
  $o$  return jsonb_build_object('token', w.token,$o$, $n$  perform public.online_or_call(b.business_id, v_phone, v_many, p);
  return jsonb_build_object('token', w.token,$n$);

-- ── 4. Merging, deleting, the copies a salon or a customer asks for ─────────────────────────────────────────────────
-- Both people's flags stay with the one that is kept.
select pg_temp.patch('public.merge_customers(uuid,uuid,uuid)',
  $o$  update waitlist set customer_id = k.id where customer_id = d.id;
$o$, $n$  update waitlist set customer_id = k.id where customer_id = d.id;
  update customer_flags f set customer_id = k.id where f.customer_id = d.id
    and not exists (select 1 from customer_flags x where x.customer_id = k.id and x.kind = f.kind);
  delete from customer_flags where customer_id = d.id;
$n$);
select pg_temp.patch('public.delete_customer(uuid,uuid,text)',
  $o$  delete from waitlist where customer_id = c.id;$o$, $n$  delete from waitlist where customer_id = c.id;
  delete from customer_flags where customer_id = c.id;$n$);
-- Deleted on request: the reasons leave the history too.
create function public.forget_flags(p_business uuid, p_customer uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update audit_log set summary = replace(summary, coalesce(before ->> 'reason', after ->> 'reason'), '—'),
    before = case when before ? 'reason' then before || '{"reason":"—"}' end, after = case when after ? 'reason' then after || '{"reason":"—"}' end
  where business_id = p_business and entity_type = 'customer_flag'
    and entity_id in (select id from customers where id = p_customer or merged_into = p_customer);
  delete from customer_flags where customer_id = p_customer;
end;
$$;
select pg_temp.patch('public.admin_person_erase(uuid,text,uuid,text,text)',
  $o$    delete from waitlist where customer_id = c.id;$o$, $n$    delete from waitlist where customer_id = c.id;
    perform public.forget_flags(p_business, c.id);$n$);
select pg_temp.patch('public.admin_person_export(uuid,text,uuid,text)',
  $o$      -- Release 7: the waitlist, and the add-ons of their bookings.$o$,
  $n$      -- Release 7: what the salon marked them with and why, and the cancellation policies of their bookings.
      'customer_flags', (select coalesce(jsonb_agg(to_jsonb(f) order by f.set_at), '[]'::jsonb) from customer_flags f where f.customer_id = p_id),
      'booking_policies', (select coalesce(jsonb_agg(to_jsonb(y) order by y.created_at), '[]'::jsonb) from booking_policies y
                           where y.id in (select a.policy_id from appointments a where a.customer_id = p_id)),
      -- Release 7: the waitlist, and the add-ons of their bookings.$n$);
select pg_temp.patch('public.export_files()',
  $o$('booking_series', null, null, 'id'),$o$, $n$('booking_series', null, null, 'id'),
    ('customer_flags', null, null, 'id'), ('booking_policies', null, null, 'id'),$n$);

-- The history of flags, with the reasons, is for the owner and managers; everything else in it reads as before.
drop policy "activity by login type" on public.audit_log;
create policy "activity by login type" on public.audit_log for select to authenticated
  using (((business_id in (select public.my_business_ids_at('viewActivity', 'yes'))
           and (branch_id is null or branch_id in (select public.my_branch_ids())))
          or (business_id in (select public.my_business_ids_at('viewActivity', 'branch'))
              and branch_id in (select public.my_branch_ids())
              -- No pay, books or plan for a manager (staff records carry salary changes).
              and entity_type not in ('employee', 'payroll_adjustment', 'payroll_line', 'payroll_run', 'period', 'plan',
                                      'stock_difference')))
         and (entity_type <> 'customer_flag' or business_id in (select public.my_business_ids(array['owner', 'manager']::member_role[]))));

revoke execute on function public.phone_flag(uuid, text, text), public.online_or_call(uuid, text, boolean, jsonb), public.page_answer(jsonb, text), public.policy_for(uuid, text),
  public.policy_ticked(uuid, jsonb), public.keep_policy(), public.save_policy(uuid, uuid, uuid, jsonb), public.policy_words(uuid),
  public.forget_flags(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.set_customer_flag(uuid, uuid, text, text), public.drop_customer_flag(uuid, uuid, text),
  public.customer_flags_of(uuid, uuid[]) from public, anon;
grant execute on function public.set_customer_flag(uuid, uuid, text, text), public.drop_customer_flag(uuid, uuid, text),
  public.customer_flags_of(uuid, uuid[]) to authenticated;

create temp table _clock2 as select clock_timestamp() as t1;
set local statement_timeout = '12s';
do $dry$
declare d text; n int;
begin
  create temp table _w2 as select clock_timestamp() w2; create temp table _l2 as select * from pg_temp.look(); create temp table _w3 as select clock_timestamp() w3;
  select count(*), left(string_agg(coalesce(a.k,b.k)||': '||left(coalesce(a.v,'-'),200)||' => '||left(coalesce(b.v,'-'),200), ' ## ' order by coalesce(a.k,b.k)), 700) into n, d from _l a full join _l2 b on a.k=b.k where a.v is distinct from b.v;
  if n > 0 then raise exception '% ANSWERS DIFFER: %', n, d; end if;
  if exists (select * from _x except select * from public.export_files()) or (select count(*) from public.export_files()) <> (select count(*)+2 from _x) then raise exception 'the files of the backup differ'; end if;
  raise exception 'DRY RUN 2, PART 2 OK, ROLLING BACK [HELD % s; answers took % s before, % s after; the same answers: %]', round(extract(epoch from clock_timestamp()-(select t0 from _clock))::numeric,1), (select round(extract(epoch from w1-w0)::numeric,2) from _w, _w1), (select round(extract(epoch from w3-w2)::numeric,2) from _w2, _w3), (select string_agg(kind||' '||c, ', ' order by kind) from (select regexp_replace(k,' [0-9a-f-]{36}.*','') kind, count(*) c from _l group by 1) z);
end $dry$;
rollback;
