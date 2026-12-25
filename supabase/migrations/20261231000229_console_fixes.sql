-- Owner Console fixes (the owner's A to Z check of 25 Dec and the Creem check of 26 Dec 2026; six choices agreed 26 Dec).
--   1. One price rule for the Console and the app: a salon's own plan, else the cheapest plan that fits.
--   2. Last Active: the newest of a sign-in and an opened app. Only real sign-ins are written as sign-ins.
--   3. A salon whose card payment is disputed: its access ends on the extra day, not on the day it had paid until.
--   4. The Console's history: no line when nothing changed. Plain words for access changes, "Deleted user" for a code.
--   5. Refused card requests: who called is kept. Without a signature they count as safe, not as a problem.
--   6. System health also gives what the last good line said (the last backup's size).
-- No salon's row is changed. One line of the technical log is marked (section 5).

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

-- ── 1. Prices ───────────────────────────────────────────────────────────────────────────────────────────────────────
-- The plan to show first: the one the salon has; else the cheapest that fits its people, by the price of 3 months. The
-- smaller plan wins when two cost the same. Advanced is only for branches of up to 5 people.
create function public.first_plan(p_business uuid) returns text
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select x.plan from (select case when s.next_from <= public.business_today(p_business) then s.next_plan else s.plan end as plan
                         from subscriptions s where s.business_id = p_business) x
     where x.plan <> 'existing' or public.keeps_old_price(p_business)),
    (select p.plan from unnest(array['starter', 'advanced', 'team']) with ordinality p (plan, n)
     where p.plan <> 'advanced' or not exists (select 1 from public.plan_branch_people(p_business) bp where bp.people > 5)
     order by public.plan_total(p_business, p.plan, 3), p.n limit 1))
$$;
revoke all on function public.first_plan(uuid) from public, anon, authenticated;

create or replace function public.plan_monthly(p_business uuid) returns bigint
language sql stable security definer set search_path = public as $$
  select coalesce(round(public.plan_total(p_business, public.first_plan(p_business), 3) / 3.0), 0)::bigint;
$$;

-- Plan & Billing opens on the same plan.
select pg_temp.patch('public.plan_offers_for(uuid)',
  $o$    'period_months', s.period_months,$o$,
  $n$    'first_plan', public.first_plan(p_business),
    'period_months', s.period_months,$n$);

-- ── 2. Last Active and sign-ins ─────────────────────────────────────────────────────────────────────────────────────
-- The app also reports a "sign-in" when a browser tab is opened again. Written only when the sign-in service has a newer
-- sign-in than the last one written for this person. Five seconds, because the two clocks can differ a little.
create or replace function public.log_access(p_event text, p_device text) returns void
language plpgsql security definer set search_path = public as $$
declare
  m members;
begin
  select * into m from members where user_id = auth.uid() and active order by created_at limit 1;
  if m.id is null then
    return;
  end if;
  if p_event = 'sign_in' and exists (
       select 1 from access_history h
       where h.business_id = m.business_id and h.member_id = m.id and h.event = 'sign_in'
         and h.created_at >= (select u.last_sign_in_at from auth.users u where u.id = m.user_id) - interval '5 seconds') then
    return;
  end if;
  insert into access_history (business_id, member_id, event, device)
  values (m.business_id, m.id, p_event, left(p_device, 120));
end;
$$;

-- Salons: the newest over everyone who works there. Accounts: each login's own.
select pg_temp.patch('public.admin_salons()',
  $o$             max(au.last_sign_in_at) as last_active
      from members mm left join auth.users au on au.id = mm.user_id group by 1$o$,
  $n$             greatest(max(au.last_sign_in_at), max(sn.last_seen_at)) as last_active
      from members mm left join auth.users au on au.id = mm.user_id left join member_seen sn on sn.member_id = mm.id group by 1$n$);
select pg_temp.patch('public.admin_accounts()',
  $o$whatsapp_ok_at timestamp with time zone, deleted_at timestamp with time zone)$o$,
  $n$whatsapp_ok_at timestamp with time zone, deleted_at timestamp with time zone, last_active timestamp with time zone) /* one more column */$n$,
  $o$           u.deleted_at
    from auth.users u$o$,
  $n$           u.deleted_at, greatest(u.last_sign_in_at, sn.last_seen_at)
    from auth.users u$n$,
  $o$    left join businesses b on b.id = m.business_id$o$,
  $n$    left join member_seen sn on sn.member_id = m.id
    left join businesses b on b.id = m.business_id$n$);

-- Overview: a line the system wrote by itself (nobody's name on it) is not a salon being used.
select pg_temp.patch('public.salon_last_active(uuid)',
  $o$a.entity_type <> 'owner_contact')$o$, $n$a.entity_type <> 'owner_contact' and a.actor_member_id is not null)$n$);
select pg_temp.patch('public.admin_salon_activity(int)',
  $o$a.entity_type <> 'owner_contact')$o$, $n$a.entity_type <> 'owner_contact' and a.actor_member_id is not null)$n$);
-- "… accounts active this week": people stay signed in for weeks, so opening the app counts too.
select pg_temp.patch('public.admin_overview()',
  $o$    from (select u.created_at, u.last_sign_in_at, u.deleted_at$o$,
  $n$    from (select u.created_at, u.deleted_at$n$,
  $o$coalesce(m.any_on, false) as any_on,$o$,
  $n$coalesce(m.any_on, false) as any_on, greatest(u.last_sign_in_at, m.seen_at) as last_active,$n$,
  $o$and not deleted and last_sign_in_at > now()$o$, $n$and not deleted and last_active > now()$n$,
  $o$bool_or(m.active) as any_on
                     from members m left join test_salons t on t.business_id = m.business_id$o$,
  $n$bool_or(m.active) as any_on,
                            max(sn.last_seen_at) as seen_at
                     from members m left join test_salons t on t.business_id = m.business_id left join member_seen sn on sn.member_id = m.id$n$);

-- ── 3. A disputed card payment ──────────────────────────────────────────────────────────────────────────────────────
-- plan_active() already ends the access on the extra day (grace_until). The Console went on saying "Paid Until" after it.
select pg_temp.patch('public.admin_salons()',
  $o$or s.paid_until >= d.today, false)$o$, $n$or least(s.paid_until, s.grace_until) >= d.today, false)$n$,
  $o$s.free_until, s.paid_until, d.today)$o$, $n$s.free_until, least(s.paid_until, s.grace_until), d.today)$n$,
  $o$then greatest(s.paid_until, s.free_until) end$o$, $n$then greatest(least(s.paid_until, s.grace_until), s.free_until) end$n$);
select pg_temp.patch('public.admin_overview()', $o$s.free_until, s.paid_until,$o$, $n$s.free_until, least(s.paid_until, s.grace_until),$n$);
select pg_temp.patch('public.admin_salon_activity(int)', $o$s.free_until, s.paid_until,$o$, $n$s.free_until, least(s.paid_until, s.grace_until),$n$);
select pg_temp.patch('public.admin_coming_up()', $o$s.free_until, s.paid_until, d.today)$o$, $n$s.free_until, least(s.paid_until, s.grace_until), d.today)$n$);
select pg_temp.patch('public.admin_log_contact(uuid,text,text)', $o$s.free_until, s.paid_until,$o$, $n$s.free_until, least(s.paid_until, s.grace_until),$n$);
-- Overview's money: after the extra days it is not a paying salon any more, and it stopped the day after them.
select pg_temp.patch('public.admin_revenue()',
  $o$      and public.salon_status(b.closed_at, s.access_type, s.free_until, s.paid_until,$o$,
  $n$      and public.salon_status(b.closed_at, s.access_type, s.free_until, least(s.paid_until, s.grace_until),$n$,
  $o$select b.id, b.name, b.code,
                     public.salon_status(b.closed_at, s.access_type, s.free_until, s.paid_until,$o$,
  $n$select b.id, b.name, b.code,
                     public.salon_status(b.closed_at, s.access_type, s.free_until, least(s.paid_until, s.grace_until),$n$,
  $o$s.paid_until + 1), s.paid_until + 1) as stopped_on$o$,
  $n$least(s.paid_until, s.grace_until) + 1), least(s.paid_until, s.grace_until) + 1) as stopped_on$n$);
-- The list says until when, and why.
select pg_temp.patch('public.admin_salon_extras()',
  $o$, mode text)$o$, $n$, mode text, grace_until date) /* one more column */$n$,
  $o$           md.mode
    from businesses b$o$, $n$           md.mode, sb.grace_until
    from businesses b
    left join subscriptions sb on sb.business_id = b.id$n$);
revoke all on function public.admin_accounts(), public.admin_salon_extras() from public, anon;
grant execute on function public.admin_accounts(), public.admin_salon_extras() to authenticated;

-- ── 4. The Console's history ────────────────────────────────────────────────────────────────────────────────────────
-- Saved again with nothing different: no line. Lines from before stay.
create or replace function public.platform_audit_write(p_action text, p_business uuid, p_subject text, p_before jsonb, p_after jsonb)
returns void language sql security definer set search_path = public as $$
  insert into platform_audit (actor, action, business_id, subject, before, after)
  select auth.uid(), p_action, p_business, p_subject, p_before, p_after
  where p_before is null or p_before is distinct from p_after;
$$;
select pg_temp.patch('public.admin_set_access(uuid,jsonb)',
  $o$s.free_until > v_today + 3650 then
    raise exception 'invalid_setting' using errcode = '22023';
  end if;
$o$, $n$s.free_until > v_today + 3650 then
    raise exception 'invalid_setting' using errcode = '22023';
  end if;
  v_after := jsonb_build_object('access_type', s.access_type, 'free_until', s.free_until, 'admin_note', s.admin_note);
  if v_after = v_before then
    return v_after;
  end if;
$n$,
  $o$    updated_at = now() where business_id = p_business;
  v_after := jsonb_build_object('access_type', s.access_type, 'free_until', s.free_until, 'admin_note', s.admin_note);
$o$, $n$    updated_at = now() where business_id = p_business;
$n$);

-- A deleted login's email is replaced by a long code. It is read as "Deleted user" wherever a name is shown.
select pg_temp.patch('public.admin_activity(uuid,int,text)',
  $o$coalesce(public.account_name(u.id), u.email::text) as actor$o$,
  $n$case when u.deleted_at is null then coalesce(public.account_name(u.id), u.email::text) else 'Deleted user' end as actor$n$,
  -- "set_end: paid, free until 2027-01-27" → "Access: end date changed (paid), free until 27 Jan 2027"
  $o$                else 'Plan: ' || e.kind$o$,
  $n$                when 'access' then 'Access: '
                  || case when e.note ~ '^(pilot|extend|set_end|end_now|comp): ' then
                       case split_part(e.note, ':', 1) when 'pilot' then 'pilot' when 'extend' then '30 more days' when 'set_end' then 'end date changed'
                         when 'end_now' then 'ended now' else 'free for good' end
                       || case substring(e.note from '^\w+: (\w+)') when 'paid' then ' (paid)' when 'trial' then ' (free period)' else '' end
                     else coalesce(regexp_replace(nullif(e.note, ''), ', free until \d{4}-\d\d-\d\d$', ''), 'changed') end
                  || case when e.note like 'comp: %' then '' else coalesce(', free until ' || to_char(e.paid_until, 'FMDD Mon YYYY'), '') end
                else 'Plan: ' || e.kind$n$);
select pg_temp.patch('public.admin_plan_events(int)',
  $o$(select u.email::text from auth.users u where u.id = e.created_by)$o$,
  $n$(select case when u.deleted_at is null then u.email::text else 'Deleted user' end from auth.users u where u.id = e.created_by)$n$);
select pg_temp.patch('public.admin_payments()',
  $o$(select u.email::text from auth.users u where u.id = e.created_by)$o$,
  $n$(select case when u.deleted_at is null then u.email::text else 'Deleted user' end from auth.users u where u.id = e.created_by)$n$,
  $o$ mu.email::text)$o$, $n$ case when mu.deleted_at is null then mu.email::text else 'Deleted user' end)$n$);
select pg_temp.patch('public.admin_platform_audit(int)',
  $o$x.id, u.email::text,$o$, $n$x.id, case when u.deleted_at is null then u.email::text else 'Deleted user' end,$n$);
select pg_temp.patch('public.admin_pilot_codes()',
  $o$c.created_at, u.email::text$o$, $n$c.created_at, case when u.deleted_at is null then u.email::text else 'Deleted user' end$n$);
select pg_temp.patch('public.admin_salons()',
  $o$ cu.email::text)$o$, $n$ case when cu.deleted_at is null then cu.email::text else 'Deleted user' end)$n$);
select pg_temp.patch('public.admin_support_threads()',
  $o$case when u.email not like '%.staff.internal' then$o$, $n$case when u.deleted_at is null and u.email not like '%.staff.internal' then$n$);

-- ── 5. Refused card requests ────────────────────────────────────────────────────────────────────────────────────────
-- refused: why a card request was turned away. source: what called, as it named itself, and whether it said test or
-- live. No secret and no address. times: how often, once an hour already has 20 lines.
alter table public.health_log
  add column refused text check (refused in ('no_signature', 'wrong_signature')),
  add column source text check (char_length(source) <= 200),
  add column times int not null default 1;

drop function public.log_health(text, boolean, text);
create function public.log_health(p_kind text, p_ok boolean, p_detail text, p_refused text default null, p_source text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_lines int;
  v_last bigint;
begin
  -- Refused requests have their own limit, so a flood of them cannot keep a real failure out of the log.
  select count(*), max(id) into v_lines, v_last from health_log
  where kind = p_kind and refused is not distinct from p_refused and created_at > now() - interval '1 hour';
  if p_refused is not null and v_lines >= 20 then
    update health_log set times = times + 1 where id = v_last;
    return;
  elsif v_lines >= 200 then
    return;
  end if;
  insert into health_log (kind, ok, detail, refused, source)
  values (p_kind, coalesce(p_ok, false) and p_refused is null, left(p_detail, 500), p_refused,
          nullif(btrim(left(regexp_replace(p_source, '[[:cntrl:]]', ' ', 'g'), 200)), ''));
end;
$$;
revoke all on function public.log_health(text, boolean, text, text, text) from public, anon, authenticated;
grant execute on function public.log_health(text, boolean, text, text, text) to service_role;

-- 23 Dec 2026, 07:57:12 in Dubai: our own check after the card function was updated, sent without a signature.
update public.health_log set refused = 'no_signature', source = 'our own check after an update'
where kind = 'card_webhook' and not ok and detail = 'Refused: the signature did not match'
  and created_at >= '2026-12-23 03:57:12+00' and created_at < '2026-12-23 03:57:13+00';

-- ── 6. System health ────────────────────────────────────────────────────────────────────────────────────────────────
-- A request without a signature is counted by itself and is no failure. One with a wrong signature stays a failure.
select pg_temp.patch('public.admin_health()',
  $o$      'last_fail_at', (select max(created_at) from health_log where kind = k and not ok),$o$,
  $n$      'last_ok', (select detail from health_log where kind = k and ok order by created_at desc limit 1),
      'last_fail_at', (select max(created_at) from health_log where kind = k and not ok and refused is distinct from 'no_signature'),$n$,
  $o$(select detail from health_log where kind = k and not ok order by$o$,
  $n$(select concat_ws(' · ', detail, source) from health_log where kind = k and not ok and refused is distinct from 'no_signature' order by$n$,
  $o$      'fails_24h', (select count(*) from health_log where kind = k and not ok and created_at > now() - interval '24 hours')));$o$,
  $n$      'fails_24h', (select coalesce(sum(times), 0) from health_log where kind = k and not ok and refused is distinct from 'no_signature'
                       and created_at > now() - interval '24 hours'),
      'refused_24h', (select coalesce(sum(times), 0) from health_log where kind = k and refused = 'no_signature' and created_at > now() - interval '24 hours'),
      'last_refused_at', (select max(created_at) from health_log where kind = k and refused = 'no_signature')));$n$);
-- Activity: plain words for what failed, and who called.
select pg_temp.patch('public.admin_activity(uuid,int,text)',
  $o$              'Error: ' || g.kind || coalesce(' on ' || nullif(g.screen, ''), '')$o$,
  $n$              case when g.refused = 'no_signature' then 'Refused a card request without a signature, so not from Creem (safe)'
                   else 'Error: ' || case g.kind when 'app_error' then 'app' when 'card_webhook' then 'card payments' when 'email' then 'emails'
                                       when 'rates' then 'exchange rates' else g.kind end end
              || coalesce(' on ' || nullif(g.screen, ''), '')$n$,
  $o$coalesce(' · ' || left(nullif(g.detail, ''), 200), '')$o$,
  $n$case when g.refused = 'no_signature' then '' else coalesce(' · ' || left(nullif(g.detail, ''), 200), '') end
              || coalesce(' · ' || g.source, '') || case when g.times > 1 then ' · ' || g.times || ' times' else '' end$n$);
