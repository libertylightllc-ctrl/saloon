begin;
set local transaction_timeout = '75s';
set local statement_timeout = '30s';
set local lock_timeout = '1s';
create temp table _c as select * from (select 'booking_rules', array['policy_on'] union all select 'appointments', array['policy_at','policy_id']) x(t, c);
create function pg_temp.pic() returns table(tbl text, h text) language plpgsql as $p$
declare r record; begin
  for r in select c.relname, coalesce((select x.c from pg_temp._c x where x.t=c.relname), '{}') as c from pg_class c where c.relnamespace='public'::regnamespace and c.relkind in ('r','p') loop
    tbl := r.relname;
    execute format('select count(*) || '':'' || coalesce(md5(string_agg(x, '','' order by x)), '''') from (select md5((to_jsonb(t) - %L::text[])::text) x from public.%I t) y', r.c, r.relname) into h;
    return next;
  end loop; end $p$;
create function pg_temp.fns() returns table(k text, n text, src text, rights text) language sql as $p$
  select p.oid::regprocedure::text, p.proname::text, md5(p.prosrc), p.prosecdef || coalesce((select string_agg(x, ',' order by x) from unnest(p.proacl::text[]) x), '') from pg_proc p where p.pronamespace='public'::regnamespace $p$;
create function pg_temp.may(p text) returns table(n text) language sql as $p$ select distinct p2.proname::text from pg_proc p2 where p2.pronamespace='public'::regnamespace and has_function_privilege(p, p2.oid, 'execute') $p$;
create function pg_temp.roles() returns table(k text, v text) language sql as $p$ select r.rolname::text, to_jsonb(r)::text || coalesce((select string_agg(m.roleid::regrole::text, ',' order by m.roleid::regrole::text) from pg_auth_members m where m.member = r.oid), '') from pg_roles r $p$;
create function pg_temp.pols() returns table(k text, v text) language sql as $p$ select schemaname||'/'||tablename||'/'||policyname, concat(cmd,roles::text,qual,with_check,permissive) from pg_policies $p$;
create function pg_temp.trgs() returns table(k text, v text) language sql as $p$ select t.tgname::text||' on '||t.tgrelid::regclass, pg_get_triggerdef(t.oid) from pg_trigger t join pg_class c on c.oid=t.tgrelid where c.relnamespace='public'::regnamespace and not tgisinternal $p$;
create function pg_temp.misc() returns table(k text, v text) language sql as $p$
  select 'sign-ins', (select count(*)||md5(coalesce(string_agg(to_jsonb(u)::text, ',' order by u.id), '')) from auth.users u) union all
  select 'stored files', (select count(*)||md5(coalesce(string_agg(to_jsonb(u)::text, ',' order by u.id), '')) from storage.objects u) union all
  select 'web requests waiting', (select count(*)::text from net.http_request_queue) $p$;
create temp table _a as select * from pg_temp.pic(); create temp table _f as select * from pg_temp.fns(); create temp table _r as select * from pg_temp.roles();
create temp table _p as select * from pg_temp.pols(); create temp table _t as select * from pg_temp.trgs(); create temp table _m as select * from pg_temp.misc();
create temp table _af as select to_jsonb(t) x from advanced_features t;
create function pg_temp.acl() returns table(k text, v text) language sql as $p$ select c.relname::text, c.relrowsecurity::text||coalesce((select string_agg(x, ',' order by x) from unnest(c.relacl::text[]) x), '')||coalesce((select string_agg(a.attname||a.attacl::text, ',' order by a.attname) from pg_attribute a where a.attrelid=c.oid and a.attacl is not null), '') from pg_class c where c.relnamespace='public'::regnamespace and c.relkind in ('r','p','v') $p$;
create temp table _ac as select * from pg_temp.acl();
create temp table _an as select n, 'anon' w from pg_temp.may('anon') union all select n, 'authenticated' from pg_temp.may('authenticated');
create temp table _j as select jobid, jobname, schedule, command, active from cron.job;
create function pg_temp.rc(j jsonb) returns text language sql as $p$ select regexp_replace(regexp_replace((j #- '{sale,branches}')::text, '"id": "[0-9a-f-]{36}",? ?', '', 'g'), '"option_of": null,? ?', '', 'g') $p$;
create temp table _sim (w text, v jsonb);
create function pg_temp.clean(j jsonb) returns jsonb language sql as $$
  select jsonb_strip_nulls(regexp_replace((j - array['id','entry_id','booking_token','receipt_token','for_pets','bather_any','groomer_any','tip_bather_minor'])::text, '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}', '#', 'g')::jsonb) $$;
create function pg_temp.sim() returns jsonb language plpgsql as $sim$
declare
  v_br uuid := '@BR@'; v_biz uuid := '@BIZ@';
  v_a uuid; v_c uuid; v_s1 uuid; v_s2 uuid; r jsonb; v_out jsonb; v_msg text; v_lines jsonb; v_old text := current_setting('request.jwt.claims', true);
begin
  begin
    perform set_config('request.jwt.claims', '{"sub":"@USER@","role":"authenticated"}', true);
    select id into v_c from customers where business_id = v_biz and merged_into is null and deleted_at is null order by created_at, id limit 1;
    v_a := create_appointment(jsonb_build_object('branch_id', v_br, 'kind', 'booking', 'customer_id', v_c, 'deposit_minor', 1000, 'deposit_method', 'cash',
      'scheduled_at', ((branch_today(v_br) + 1)::text || ' 11:00')::timestamp at time zone 'Asia/Dubai', 'service_ids', jsonb_build_array('@SV1@', '@SV2@')));
    v_out := jsonb_build_object('booking', (select pg_temp.clean(to_jsonb(x)) from appointments x where id = v_a),
      'booking services', (select jsonb_agg(pg_temp.clean(to_jsonb(x)) order by name_snapshot) from appointment_services x where appointment_id = v_a));
    v_lines := '[{"kind":"service","service_id":"@SV1@","qty":1},{"kind":"service","service_id":"@SV2@","qty":1}]';
    r := create_sale(jsonb_build_object('branch_id', v_br, 'client_ref', 'dry-1', 'lines', v_lines, 'payments', '[{"method":"cash","amount_minor":6000}]'::jsonb));
    v_s1 := (r ->> 'sale_id')::uuid;
    r := create_sale(jsonb_build_object('branch_id', v_br, 'client_ref', 'dry-2', 'appointment_id', v_a, 'lines', v_lines, 'payments', '[{"method":"card","amount_minor":5000}]'::jsonb));
    v_s2 := (r ->> 'sale_id')::uuid;
    v_out := v_out || jsonb_build_object(
      'sales', (select jsonb_agg(pg_temp.clean(to_jsonb(x)) order by number) from sales x where id in (v_s1, v_s2)),
      'lines', (select jsonb_agg(pg_temp.clean(to_jsonb(x)) || jsonb_build_object('of', s.client_ref) order by s.number, x.name_snapshot) from sale_lines x join sales s on s.id = x.sale_id where s.id in (v_s1, v_s2)),
      'payments', (select jsonb_agg(pg_temp.clean(to_jsonb(x)) order by amount_minor) from sale_payments x where sale_id in (v_s1, v_s2)),
      'books', (select jsonb_agg(jsonb_build_object('type', e.source_type, 'memo', e.memo, 'account', c.name, 'debit', l.debit_minor, 'credit', l.credit_minor) order by e.source_type, e.memo, c.name, l.debit_minor, l.credit_minor)
                from journal_entries e join journal_lines l on l.entry_id = e.id join accounts c on c.id = l.account_id where e.source_id in (v_a, v_s1, v_s2)),
      'booking after', (select pg_temp.clean(to_jsonb(x)) from appointments x where id = v_a),
      'activity', (select jsonb_agg(x.action || ' ' || x.summary order by x.summary) from audit_log x where x.entity_id in (v_a, v_s1, v_s2)),
      'receipts', (select jsonb_agg(pg_temp.rc(public.public_receipt(x.receipt_token)) order by number) from sales x where id in (v_s1, v_s2)));
    raise exception 'undo the test';
  exception when others then
    v_msg := sqlerrm;
  end;
  perform set_config('request.jwt.claims', coalesce(v_old, ''), true);
  if v_msg <> 'undo the test' then raise exception 'the test booking or sale failed: %', v_msg; end if;
  return v_out;
end $sim$;
insert into _sim values ('before', pg_temp.sim());
create function pg_temp.sums() returns table(k text, v text) language sql as $p$
  select b.id::text, concat_ws('/', (select concat_ws(',', count(*), sum(total_minor), sum(tip_minor), sum(refunded_minor)) from sales where branch_id=b.id),
    (select concat_ws(',', count(*), sum(amount_minor), sum(tip_minor)) from refunds where branch_id=b.id), (select concat_ws(',', count(*), sum(amount_minor)) from tip_payouts where branch_id=b.id),
    (select concat_ws(',', count(*), sum(expected_cash_minor), sum(counted_cash_minor), sum(variance_minor)) from cash_closings where branch_id=b.id), public.drawer_cash_on(b.id, public.branch_today(b.id))) from branches b $p$;
create temp table _su as select * from pg_temp.sums();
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
create function pg_temp.err(q text) returns text language plpgsql as $p$ begin execute q; return 'ok'; exception when others then return sqlerrm; end $p$;
create function pg_temp.want(what text, got text, want text) returns void language plpgsql as $p$ begin if got is distinct from want then raise exception '%: got %, wanted %', what, got, want; end if; end $p$;
create function pg_temp.sima1() returns jsonb language plpgsql as $sim$
declare a uuid := 'd2700000-0000-4000-8000-0000000000a2'; a9 uuid := 'd2700000-0000-4000-8000-0000000000a3'; b uuid; br uuid; e1 uuid; e2 uuid; sv uuid; d date; at timestamptz; o jsonb := '{}'; v text; v_msg text; l0 text; l1 text; tk text; tk2 text; ap uuid; s1 uuid; op jsonb; n int; t text; v_old text := current_setting('request.jwt.claims', true); ow text; anon text := '{"role":"anon"}'; hc jsonb;
begin
  begin
    insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
    select x, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'dryrun-'||right(x::text,2)||'@test.invalid', now(), now(), now(), '{}', '{}' from unnest(array[a,a9]) x;
    perform set_config('request.jwt.claims', json_build_object('sub', a9, 'role', 'authenticated')::text, true);
    perform create_business('{"business_name":"Dry Run Other","owner_name":"Dry Run","mode":"gents","vat_mode":"off"}');
    ow := json_build_object('sub', a, 'role', 'authenticated')::text; perform set_config('request.jwt.claims', ow, true);
    b := (create_business('{"business_name":"Dry Run A1","owner_name":"Dry Run","mode":"gents","vat_mode":"off"}') ->> 'business_id')::uuid;
    select id into br from branches where business_id=b; d := branch_today(br)+4; at := (d::text||' 10:00')::timestamp at time zone branch_tz(br);
    update branches set opening_hours='{"days":[0,1,2,3,4,5,6]}', booking_slug='dry-run-a1', settings=settings||'{"online_booking":true}' where id=br;
    insert into employees (business_id,branch_id,full_name,role_title,commission_bps) values (b,br,'Person One','staff',1000) returning id into e1;
    insert into employees (business_id,branch_id,full_name,role_title,commission_bps) values (b,br,'Person Two','staff',1000) returning id into e2;
    insert into services (business_id,category_id,name,price_minor,duration_min,tax_category,for_pets) values (b,(select id from service_categories where business_id=b order by id limit 1),'Dry Cut',5000,30,'hair_service',false) returning id into sv;
    hc := jsonb_build_object('slug','dry-run-a1','service_ids',jsonb_build_array(sv),'employee_id',e1,'starts_at',at,'name','Dry Guest','phone','+971501580003','language','en');
    -- 1. a request nobody answers
    perform set_config('role','anon',true); perform set_config('request.jwt.claims',anon,true);
    perform pg_temp.want('no rules, nothing new on the page', (public_booking_page('dry-run-a1')->'salon' ? 'days_ahead')::text, 'false');
    select string_agg(slot,' ' order by starts_at) into l0 from public_booking_slots('dry-run-a1',d,array[sv],e1,false);
    perform pg_temp.want('10:00 is free first', (l0 like '%10:00%')::text, 'true');
    perform set_config('role','postgres',true); perform set_config('request.jwt.claims',ow,true);
    perform save_booking_rules(br,'{"min_notice_min":30,"days_ahead":60,"approve_first":true,"answer_hours":12,"waitlist_on":true}');
    perform set_config('role','anon',true); perform set_config('request.jwt.claims',anon,true);
    tk := public_book(hc)->>'token';
    perform pg_temp.want('the customer sees that it waits', public_booking(tk)->>'approval','waiting');
    select string_agg(slot,' ' order by starts_at) into l1 from public_booking_slots('dry-run-a1',d,array[sv],e1,false);
    perform pg_temp.want('its time is held', (l1 like '%10:00%')::text, 'false');
    begin perform public_book(hc||'{"phone":"+971501580004"}'); raise exception 'taken twice'; exception when others then perform pg_temp.want('nobody else gets it', sqlerrm, 'slot_taken'); end;
    perform set_config('role','postgres',true); perform set_config('request.jwt.claims','',true);
    select id into ap from appointments where booking_token=tk;
    perform pg_temp.want('nothing ends early', end_late_requests()::text,'0');
    update appointments set approval_until=now()-interval '1 minute' where id=ap;
    perform pg_temp.want('one request ends', end_late_requests()::text,'1');
    perform pg_temp.want('it ended', (select approval||'/'||status from appointments where id=ap),'timed_out/cancelled');
    perform set_config('role','anon',true); perform set_config('request.jwt.claims',anon,true);
    select string_agg(slot,' ' order by starts_at) into l1 from public_booking_slots('dry-run-a1',d,array[sv],e1,false);
    perform pg_temp.want('the free times are as before', l1, l0);
    tk2 := public_book(hc||'{"phone":"+971501580004"}')->>'token';
    perform set_config('role','postgres',true); perform set_config('request.jwt.claims',ow,true);
    select id into ap from appointments where booking_token=tk2; perform answer_booking(ap,true);
    perform pg_temp.want('booked again and confirmed', (select approval||'/'||status from appointments where id=ap),'approved/booked');
    o := o || '{"request":"held, freed, booked again"}';
    -- 2. add-ons, booked and sold
    perform save_booking_rules(br,'{"min_notice_min":30,"days_ahead":60,"approve_first":false,"waitlist_on":true}');
    perform save_service_options(sv,'[{"name":"Length","pick":"one","required":true,"items":[{"name":"Short","price_minor":0,"minutes":0},{"name":"Long","price_minor":2000,"minutes":15}]},{"name":"Extras","pick":"any","items":[{"name":"Wash","price_minor":1000,"minutes":10}]}]');
    select jsonb_agg(id) into op from service_options where business_id=b and name in ('Long','Wash');
    perform set_config('role','anon',true); perform set_config('request.jwt.claims',anon,true);
    tk := public_book(hc||jsonb_build_object('option_ids',op,'starts_at',at+interval '3 hours','phone','+971501580005'))->>'token';
    perform set_config('role','postgres',true); perform set_config('request.jwt.claims',ow,true);
    select id into ap from appointments where booking_token=tk;
    perform pg_temp.want('minutes with add-ons', (select duration_min::text from appointments where id=ap),'55');
    s1 := (create_sale(jsonb_build_object('branch_id',br,'client_ref','dry-a1','appointment_id',ap,'lines',jsonb_build_array(jsonb_build_object('kind','service','service_id',sv,'booked',true,'employee_id',e1,'option_ids',op)),'payments','[{"method":"cash","amount_minor":8000}]'::jsonb))->>'sale_id')::uuid;
    perform pg_temp.want('the sale', (select total_minor||'/'||(select count(*) from sale_lines where sale_id=s1)||'/'||(select sum(commission_minor) from sale_lines where sale_id=s1) from sales where id=s1),'8000/3/800');
    if exists (select 1 from journal_entries e join journal_lines l on l.entry_id=e.id where e.business_id=b group by e.id having sum(l.debit_minor)<>sum(l.credit_minor)) then raise exception 'an entry does not balance'; end if;
    o := o || '{"add-ons":"55 min, 80.00, books balance"}';
    -- 3. a price by person
    perform save_staff_prices(sv,jsonb_build_array(jsonb_build_object('employee_id',e2,'price_minor',6000,'duration_min',45)));
    perform pg_temp.want('price by person', (select string_agg(q.price_minor||'/'||q.minutes,' ' order by x.i) from (values (1,e1),(2,e2),(3,null::uuid)) x(i,e), lateral service_quote(sv,x.e) q),'5000/30 6000/45 5000/30');
    -- 4. the waitlist
    perform set_config('role','anon',true); perform set_config('request.jwt.claims',anon,true);
    tk := public_waitlist_join(jsonb_build_object('slug','dry-run-a1','service_ids',jsonb_build_array(sv),'option_ids',op,'day',d+1,'name','Dry Wait','phone','+971501580006'))->>'token';
    perform set_config('role','authenticated',true); perform set_config('request.jwt.claims',ow,true);
    perform pg_temp.want('the owner sees one waiting', jsonb_array_length(waitlist_open(br))::text,'1');
    -- 5. who may read and change
    foreach t in array array['booking_rules','service_option_groups','service_options','appointment_options','service_staff_prices','waitlist'] loop
      execute format('select count(*) from public.%I%s', t, '') into n; if t<>'waitlist' and n=0 then raise exception 'the owner cannot read %',t; end if;
    end loop;
    raise exception 'unreached';
  exception when others then get stacked diagnostics v_msg = message_text, v = pg_exception_context; end;
  perform set_config('role','postgres',true); perform set_config('request.jwt.claims', coalesce(v_old,''), true);
  if v_msg <> 'unreached' then raise exception 'the A-1 test failed: % %', v_msg, left(v,500); end if;
  return o || '{"price by person":"ok","waitlist":"ok"}';
end $sim$;
create function pg_temp.on_day(p uuid, dd date, t text) returns timestamptz language sql security definer as $p$ select (dd::text||' '||t)::timestamp at time zone public.branch_tz(p) $p$;
create function pg_temp.simc() returns jsonb language plpgsql as $sim$
declare a uuid := 'd2700000-0000-4000-8000-0000000000a6'; b uuid; br uuid; e1 uuid; e2 uuid; cu uuid; cut uuid; col uuid; d date; o jsonb := '{}'; v text; v_msg text; tk text; ap uuid; g uuid; x1 uuid; x2 uuid; j jsonb; n int; l0 text; l1 text; dts timestamptz[]; s0 text; ow text; anon text := '{"role":"anon"}'; v_old text := current_setting('request.jwt.claims', true);
begin
  begin
    insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
    values (a, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'dryrun-a6@test.invalid', now(), now(), now(), '{}', '{}');
    ow := json_build_object('sub', a, 'role', 'authenticated')::text; perform set_config('request.jwt.claims', ow, true);
    b := (create_business('{"business_name":"Dry Run a6","owner_name":"Dry Run","mode":"gents","vat_mode":"off"}') ->> 'business_id')::uuid;
    select id into br from branches where business_id=b; d := branch_today(br)+4;
    update branches set opening_hours='{"days":[0,1,2,3,4,5,6]}', booking_slug='dry-run-a6', settings=settings||'{"online_booking":true}' where id=br;
    update employees set active=false where business_id=b;
    insert into employees (business_id,branch_id,full_name,role_title,commission_bps) values (b,br,'Person One','staff',1000) returning id into e1;
    insert into employees (business_id,branch_id,full_name,role_title,commission_bps) values (b,br,'Person Two','staff',1000) returning id into e2;
    insert into services (business_id,category_id,name,price_minor,duration_min,tax_category,for_pets) values (b,(select id from service_categories where business_id=b order by id limit 1),'Dry Cut',5000,30,'hair_service',false) returning id into cut;
    insert into services (business_id,category_id,name,price_minor,duration_min,tax_category,for_pets) values (b,(select id from service_categories where business_id=b order by id limit 1),'Dry Colour',20000,90,'hair_service',false) returning id into col;
    insert into customers (business_id, name, phone) values (b, 'Dry Person', '+971501580011') returning id into cu;
    -- Flags and the policy, as the salon and its customers use them. Nothing of it stays.
    perform save_booking_rules(br, '{"min_notice_min":30,"days_ahead":60}');
    perform set_config('role','anon',true); perform set_config('request.jwt.claims',anon,true);
    if public_booking_page('dry-run-a6') -> 'salon' ? 'policy' then raise exception 'a policy before there is one'; end if;
    tk := public_book(jsonb_build_object('page',240,'slug','dry-run-a6','service_ids',jsonb_build_array(cut),'starts_at',(d::text||' 10:00')::timestamp at time zone 'Asia/Dubai','name','Dry Person','phone','+971501580011','language','en')) ->> 'token';
    if public_booking(tk) ? 'policy' then raise exception 'the first booking keeps a policy'; end if;
    if pg_temp.err(format('select set_customer_flag(%L, %L, %L, %L)', br, cu, 'blocked', 'By a visitor')) not like 'permission denied%' then raise exception 'a visitor may set a flag'; end if;
    if pg_temp.err(format('select phone_flag(%L, %L, %L)', b, '+971501580011', 'blocked')) not like 'permission denied%' then raise exception 'a visitor may ask about a number'; end if;
    perform set_config('role','postgres',true); perform set_config('request.jwt.claims',ow,true);
    perform pg_temp.want('no reason', pg_temp.err(format('select set_customer_flag(%L, %L, %L, %L)', br, cu, 'blocked', ' ')), 'reason_required');
    perform set_customer_flag(br, cu, 'deposit', 'Dry reason one'); perform set_customer_flag(br, cu, 'blocked', 'Dry reason two');
    perform pg_temp.want('the owner reads both', (select string_agg((x ->> 'kind')||':'||(x ->> 'reason'), ', ' order by x ->> 'kind') from jsonb_array_elements(customer_flags_of(br, array[cu])) x), 'blocked:Dry reason two, deposit:Dry reason one');
    perform pg_temp.want('the booking made before stays', (select status::text from appointments where booking_token=tk), 'booked');
    v := format('select public_book(%L::jsonb)', jsonb_build_object('page',240,'slug','dry-run-a6','service_ids',jsonb_build_array(cut),'starts_at',(d::text||' 12:00')::timestamp at time zone 'Asia/Dubai','name','Dry Person','phone','+971501580011','language','en'));
    perform set_config('role','anon',true); perform set_config('request.jwt.claims',anon,true);
    perform pg_temp.want('blocked', pg_temp.err(v), 'please_call');
    perform pg_temp.want('blocked, an old page', pg_temp.err(replace(v, '"page": 240, ', '')), 'booking_unavailable');
    perform set_config('role','postgres',true); perform set_config('request.jwt.claims',ow,true);
    perform pg_temp.want('nothing was booked', (select count(*)::text from appointments where business_id=b), '1');
    x1 := create_appointment(jsonb_build_object('branch_id',br,'kind','booking','customer_id',cu,'service_ids',jsonb_build_array(cut),'employee_id',e1,'scheduled_at',(d::text||' 14:00')::timestamp at time zone 'Asia/Dubai'));
    perform pg_temp.want('the team can book', (select status::text from appointments where id=x1), 'booked');
    perform drop_customer_flag(br, cu, 'blocked');
    perform pg_temp.want('no words', pg_temp.err(format('select save_booking_rules(%L, %L)', br, '{"min_notice_min":30,"days_ahead":60,"policy_on":true}')), 'policy_words_required');
    perform save_booking_rules(br, '{"min_notice_min":30,"days_ahead":60,"policy_on":true,"policy":{"en":"Please tell us one day before."}}');
    perform set_config('role','anon',true); perform set_config('request.jwt.claims',anon,true);
    j := public_booking_page('dry-run-a6') #> '{salon,policy}';
    perform pg_temp.want('the page shows the words', j #>> '{0,words}', 'Please tell us one day before.');
    perform pg_temp.want('not ticked', pg_temp.err(v), 'policy_required');
    perform pg_temp.want('not ticked, an old page', pg_temp.err(replace(v, '"page": 240, ', '')), 'booking_unavailable');
    tk := public_book(jsonb_build_object('page',240,'slug','dry-run-a6','service_ids',jsonb_build_array(cut),'starts_at',(d::text||' 12:00')::timestamp at time zone 'Asia/Dubai','name','Dry Person','phone','+971501580011','language','en','policy',j #>> '{0,id}')) ->> 'token';
    perform pg_temp.want('the private link keeps them', public_booking(tk) #>> '{policy,words}', 'Please tell us one day before.');
    perform set_config('role','postgres',true); perform set_config('request.jwt.claims',ow,true);
    perform save_booking_rules(br, '{"min_notice_min":30,"days_ahead":60,"policy_on":false}');
    perform pg_temp.want('switched off, the booking keeps its terms', (select (policy_id is not null and policy_at is not null)::text from appointments where booking_token=tk), 'true');
    perform pg_temp.want('no money and no stock', (select count(*) from journal_entries where business_id=b)||'/'||(select count(*) from sales where business_id=b), '0/0');
    perform pg_temp.want('history', (select count(*)::text from audit_log where business_id=b and entity_type='customer_flag'), '3');
    o := o || '{"blocked online":"please call, nothing booked","an old page":"not available right now","the team":"can book","the policy":"ticked and kept","switched off":"the booking keeps its terms"}';
    if exists (select 1 from journal_entries e join journal_lines l on l.entry_id=e.id where e.business_id=b group by e.id having sum(l.debit_minor)<>sum(l.credit_minor)) then raise exception 'an entry does not balance'; end if;
    raise exception 'unreached';
  exception when others then get stacked diagnostics v_msg = message_text, v = pg_exception_context; end;
  perform set_config('role','postgres',true); perform set_config('request.jwt.claims', coalesce(v_old,''), true);
  if v_msg <> 'unreached' then raise exception 'the simc test failed: % %', v_msg, left(v,500); end if;
  return o;
end $sim$;
create function pg_temp.simpet() returns jsonb language plpgsql as $sim$
declare
  a uuid := 'd2700000-0000-4000-8000-0000000000a0'; b uuid; br uuid; g1 uuid; g2 uuid; cu uuid; sv uuid; p1 uuid; w uuid; s1 uuid; r record; o jsonb := '{}'; v text; v_msg text; v_old text := current_setting('request.jwt.claims', true); mon date;
begin
  begin
    insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
    values (a, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'dryrun-a0@test.invalid', now(), now(), now(), '{}', '{}');
    perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
    b := (create_business(jsonb_build_object('business_name', 'Dry Run Pets', 'owner_name', 'Dry Run', 'mode', 'pets', 'opening_hours', '{"days":[1,2,3,4,5,6]}'::jsonb,
      'week_hours', (select jsonb_agg(jsonb_build_object('weekday', x, 'hours', '[[540,1260]]'::jsonb)) from generate_series(1, 6) x), 'day_end_min', 0)) ->> 'business_id')::uuid;
    select id into br from branches where business_id = b;
    insert into employees (business_id, branch_id, full_name, role_title, commission_bps) values (b, br, 'Groomer', 'staff', 2000) returning id into g1;
    insert into employees (business_id, branch_id, full_name, role_title, commission_bps) values (b, br, 'Bather', 'bather', 1000) returning id into g2;
    insert into customers (business_id, name, phone) values (b, 'Dry Run Person', '+971500000078') returning id into cu;
    update services set bath_time_bps = 4000, bath_price_bps = 4000 where business_id = b and name = 'Full Groom' returning id into sv;
    p1 := save_pet(jsonb_build_object('customer_id', cu, 'name', 'Dog One', 'kind', 'dog', 'size', 'small'));
    mon := branch_today(br) + 7 - ((extract(isodow from branch_today(br))::int + 6) % 7);
    w := create_appointment(jsonb_build_object('branch_id', br, 'kind', 'booking', 'customer_id', cu, 'scheduled_at', (mon::text || ' 10:00')::timestamp at time zone 'Asia/Dubai',
      'pet_id', p1, 'service_ids', jsonb_build_array(sv), 'employee_id', g1, 'bather_id', g2));
    select string_agg(k.part || ' ' || e.full_name || ' ' || to_char(k.starts_at at time zone 'Asia/Dubai', 'HH24:MI') || ' ' || k.minutes || ' min', ', ' order by k.starts_at) into v from appointment_blocks k join employees e on e.id = k.employee_id where k.appointment_id = w;
    if v not like 'bath Bather 10:00%groom Groomer%' then raise exception 'the shared booking: %', v; end if;
    o := o || jsonb_build_object('booking', v);
    s1 := (create_sale(jsonb_build_object('branch_id', br, 'client_ref', 'dry-p1', 'appointment_id', w, 'customer_id', cu, 'tip_minor', 1001, 'tip_bather_minor', 500,
      'lines', jsonb_build_array(jsonb_build_object('kind', 'service', 'service_id', sv, 'booked', true, 'pet_id', p1, 'employee_id', g1, 'bather_id', g2)), 'payments', '[{"method":"cash","amount_minor":16001}]'::jsonb)) ->> 'sale_id')::uuid;
    select string_agg(e.full_name || ' ' || x.net_minor || ' commission ' || x.commission_minor, ', ' order by e.full_name) into v from sale_line_people x join employees e on e.id = x.employee_id where x.sale_id = s1;
    if v is distinct from 'Bather 6000 commission 600, Groomer 9000 commission 1800' then raise exception 'the shares: %', v; end if;
    o := o || jsonb_build_object('shares', v);
    select string_agg(full_name || ' ' || owed_minor, ', ' order by full_name) into v from tips_owed(br) where owed_minor <> 0;
    if v is distinct from 'Bather 500, Groomer 501' then raise exception 'the tip: %', v; end if;
    o := o || jsonb_build_object('tip', v);
    perform refund_sale(jsonb_build_object('sale_id', s1, 'amount_minor', 16001, 'method', 'cash', 'reason', 'Dry run', 'refund_tip', true));
    select string_agg(amount_minor || ' tip ' || tip_minor || ' of it the bather ' || tip_bather_minor, ', ') into v from refunds where sale_id = s1;
    if (select sum(tip_minor)||'/'||sum(tip_bather_minor) from refunds where sale_id = s1) is distinct from '1001/500' then raise exception 'the refund: %', v; end if;
    if exists (select 1 from tips_owed(br) where owed_minor <> 0) then raise exception 'a tip is still owed after the refund'; end if;
    o := o || jsonb_build_object('refund', v, 'sale after', (select status::text from sales where id = s1));
    if exists (select 1 from journal_entries e join journal_lines l on l.entry_id = e.id where e.business_id = b group by e.id having sum(l.debit_minor) <> sum(l.credit_minor)) then raise exception 'an entry does not balance'; end if;
    o := o || jsonb_build_object('books balance, entries', (select count(*) from journal_entries where business_id = b));
    raise exception 'undo the test';
  exception when others then get stacked diagnostics v_msg = message_text, v = pg_exception_context; end;
  perform set_config('request.jwt.claims', coalesce(v_old, ''), true);
  if v_msg <> 'undo the test' then raise exception 'the pet sale test failed: % %', v_msg, left(v, 500); end if;
  return o;
end $sim$;
set local statement_timeout = '11s';
do $dry$
#variable_conflict use_column
declare d text; pet jsonb; r record; n int; cv text := ''; f1 int; f2 int; f3 int; f4 int;
begin
  insert into _sim values ('after', pg_temp.sim());
  select string_agg(k || ': ' || left(((select v from _sim where w='before') -> k)::text, 250) || ' => ' || left(((select v from _sim where w='after') -> k)::text, 250), ' ## ') into d from (select jsonb_object_keys(v) as k from _sim union select jsonb_object_keys(v) from _sim) x where (select v from _sim where w='before') -> k is distinct from (select v from _sim where w='after') -> k;
  if d is not null then raise exception 'the normal booking or sales differ: %', d; end if;
  pet := pg_temp.simpet() || pg_temp.sima1() || pg_temp.simc();
  select string_agg(coalesce(a.k,b.k), ', ') into d from _su a full join pg_temp.sums() b on a.k=b.k where a.v is distinct from b.v; if d is not null then raise exception 'sales, tips or cash of a branch differ: %', d; end if;
  select string_agg(x.receipt_no, ', ') into d from sales x where x.receipt_no = '@RCPT@' having count(*) <> 1; if d is not null then raise exception '@RCPT@'; end if;
  select string_agg(coalesce(a.tbl,b.tbl), ', ') into d from _a a full join pg_temp.pic() b on a.tbl=b.tbl where a.h is distinct from b.h and not (coalesce(b.tbl,'') in ('booking_policies','customer_flags') and b.h = '0:' and a.h is null);
  if d is not null then raise exception 'a table differs: %', d; end if;
  for r in select * from _c loop
    execute format('select count(distinct x), min(x::text) from (select (select jsonb_object_agg(k, v) from jsonb_each(to_jsonb(t)) j(k, v) where k = any(%L::text[])) x from public.%I t) y', r.c, r.t) into n, d;
    if n > 1 or (n = 1 and d::jsonb is distinct from ('{"booking_rules": {"policy_on": false}, "appointments": {"policy_at": null, "policy_id": null}}'::jsonb -> r.t)) then raise exception 'new columns of % are not empty: %', r.t, d; end if; cv := cv || r.t || ' ' || coalesce(d, 'no rows') || '; ';
  end loop;
  select string_agg(coalesce(f.k,g.k), ', ' order by 1) into d from _f f full join pg_temp.fns() g on g.k=f.k where row(f.src,f.rights) is distinct from row(g.src,g.rights) and coalesce(g.n,f.n) not in ('admin_person_erase','admin_person_export','book_rules_json','customer_flags_of','delete_customer','drop_customer_flag','export_files','forget_flags','keep_policy','merge_customers','online_or_call','page_answer','phone_flag','policy_for','policy_ticked','policy_words','public_book','public_book_guests','public_book_pets','public_booking','public_waitlist_join','save_booking_rules','save_policy','set_customer_flag');
  if d is not null then raise exception 'another function differs: %', d; end if;
  select string_agg(f.k, ', ') into d from _f f join pg_temp.fns() g on g.k=f.k where f.rights <> g.rights; if d is not null then raise exception 'rights of an old function differ: %', d; end if;
  select string_agg(n, ', ') into d from unnest(array['admin_person_erase','admin_person_export','book_rules_json','delete_customer','export_files','merge_customers','public_book','public_book_guests','public_book_pets','public_booking','public_waitlist_join','save_booking_rules']) n where not exists (select 1 from _f where _f.n = n.n) or (select string_agg(src, ',' order by src) from _f where _f.n = n.n) is not distinct from (select string_agg(src, ',' order by src) from pg_temp.fns() g where g.n = n.n);
  if d is not null then raise exception 'should have changed: %', d; end if;
  select string_agg(n, ', ') into d from unnest(array['customer_flags_of','drop_customer_flag','forget_flags','keep_policy','online_or_call','page_answer','phone_flag','policy_for','policy_ticked','policy_words','save_policy','set_customer_flag']) n where exists (select 1 from _f where _f.n = n.n) or (select count(*) from pg_temp.fns() g where g.n = n.n) <> 1; if d is not null then raise exception 'new functions: %', d; end if;
  select string_agg(f.n, ', ') into d from (select n, string_agg(rights, ' ' order by rights) r from _f group by n) f join (select n, string_agg(rights, ' ' order by rights) r from pg_temp.fns() group by n) h on h.n=f.n where f.r <> h.r; if d is not null then raise exception 'rights of an old function differ, by name: %', d; end if;
  if (select count(*) from _f f where f.n in ('admin_person_erase','admin_person_export','book_rules_json','delete_customer','export_files','merge_customers','public_book','public_book_guests','public_book_pets','public_booking','public_waitlist_join','save_booking_rules')) <> (select count(*) from pg_temp.fns() g where g.n in ('admin_person_erase','admin_person_export','book_rules_json','delete_customer','export_files','merge_customers','public_book','public_book_guests','public_book_pets','public_booking','public_waitlist_join','save_booking_rules')) then raise exception 'an old function is there twice'; end if;
  select string_agg(n, ', ' order by n collate "C") into d from (select n from pg_temp.may('anon') except select n from _an where w='anon') x; if coalesce(d,'') <> '' then raise exception 'a visitor may now call: %', d; end if;
  select string_agg(n, ', ' order by n collate "C") into d from (select n from pg_temp.may('authenticated') except select n from _an where w='authenticated') x; if coalesce(d,'') <> 'customer_flags_of, drop_customer_flag, set_customer_flag' then raise exception 'a signed-in person may now call: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ', ') into d from _r a full join pg_temp.roles() b on a.k=b.k where a.v is distinct from b.v; if d is not null then raise exception 'a database user differs: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ', ') into d from _m a full join pg_temp.misc() b on a.k=b.k where a.v is distinct from b.v; if d is not null then raise exception 'differs: %', d; end if;
  select string_agg(coalesce(a.jobname,b.jobname), ', ') into d from _j a full join cron.job b using (jobid) where row(a.jobname,a.schedule,a.command,a.active) is distinct from row(b.jobname,b.schedule,b.command,b.active); if d is not null then raise exception 'timed jobs: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ' | ' order by coalesce(a.k,b.k)) into d from _p a full join pg_temp.pols() b on a.k=b.k where a.v is distinct from b.v; 
  if d is distinct from (select string_agg(x, ' | ' order by x) from unnest(array['public/audit_log/activity by login type','public/booking_policies/members read the policy','public/customer_flags/owner and managers read flags']) x) then raise exception 'rules: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ', ') into d from _ac a full join pg_temp.acl() b on a.k=b.k where a.v is distinct from b.v and coalesce(b.k,'') not in ('booking_policies','customer_flags',''); if d is not null then raise exception 'who may read a table differs: %', d; end if;
  for r in select x t from unnest(array['booking_policies','customer_flags']) x loop
    if not (select relrowsecurity from pg_class where oid=('public.'||r.t)::regclass) or has_any_column_privilege('anon','public.'||r.t,'select,insert,update') or has_table_privilege('anon','public.'||r.t,'delete,truncate') or has_any_column_privilege('authenticated','public.'||r.t,'insert,update') or has_table_privilege('authenticated','public.'||r.t,'delete,truncate') or has_table_privilege('authenticated','public.'||r.t,'select') is distinct from (r.t<>'waitlist') then raise exception 'rights of the new table %', r.t; end if;
  end loop;
  if has_column_privilege('authenticated','public.waitlist','token','select') then raise exception 'the private link can be read'; end if;
  select string_agg(coalesce(a.k,b.k), ', ') into d from _t a full join pg_temp.trgs() b on a.k=b.k where a.v is distinct from b.v and split_part(coalesce(b.k,''),' on ',1) not in ('appointments_policy_kept','customer_flags_broadcast'); if d is not null then raise exception 'triggers: %', d; end if;
  raise exception 'DRY RUN OK, ROLLING BACK [TABLES HELD % s, of it the files % s; tables % -> % (% old rows same); functions % -> % (changed %, new %, the other % same); sign-ins %; database users % same; timed jobs % -> %; rules % -> %; triggers % -> %; branches with the same sales, tips and cash %; tests: %]',
    round(extract(epoch from clock_timestamp() - (select t0 from _clock))::numeric, 1), round(extract(epoch from (select t1 from _clock2) - (select t0 from _clock))::numeric, 1),
    (select count(*) from _a), (select count(*) from pg_temp.pic()), (select sum(split_part(h,':',1)::bigint) from _a), (select count(*) from _f), (select count(*) from pg_temp.fns()), (select count(*) from _f where n in ('admin_person_erase','admin_person_export','book_rules_json','delete_customer','export_files','merge_customers','public_book','public_book_guests','public_book_pets','public_booking','public_waitlist_join','save_booking_rules')), array_length(array['customer_flags_of','drop_customer_flag','forget_flags','keep_policy','online_or_call','page_answer','phone_flag','policy_for','policy_ticked','policy_words','save_policy','set_customer_flag'],1), (select count(*) from _f where n not in ('admin_person_erase','admin_person_export','book_rules_json','delete_customer','export_files','merge_customers','public_book','public_book_guests','public_book_pets','public_booking','public_waitlist_join','save_booking_rules')),
    (select count(*) from auth.users), (select count(*) from _r), (select count(*) from _j), (select count(*) from cron.job), (select count(*) from _p), (select count(*) from pg_temp.pols()), (select count(*) from _t), (select count(*) from pg_temp.trgs()), (select count(*) from _su), pet;
end
$dry$;
rollback;
