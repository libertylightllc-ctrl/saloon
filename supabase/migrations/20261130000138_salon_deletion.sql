-- Platform console, still-open brief of 29 Nov 2026, Part 3.2 (second half): delete a closed salon's data.
--
-- Only for a closed salon, with a reason and the salon's code typed. Its owners are emailed at once, in their language
-- (a test salon's are not); 30 days later the scheduled job removes the salon's stored files, then all of its data
-- and staff logins in one step. What stays: one line in Changes with the salon's code and the date, and Saloqo's own
-- money records for it (plan payments, invoices, refunds, card payments: tax rules need them), shown as "Deleted salon
-- <code>", so the console's payment totals do not change. "Keep data", or reopening the salon, stops it before then.
-- The owner's own account is not deleted here (Console → Accounts does that). This is the first permanent delete in
-- the app: nothing financial of a salon that still exists is ever deleted.

-- 1. Saloqo's own money records outlive a salon: the link is cleared, the salon's code kept on them.
alter table public.plan_events drop constraint plan_events_business_id_fkey;
alter table public.plan_events alter column business_id drop not null;
alter table public.plan_events add constraint plan_events_business_id_fkey
  foreign key (business_id) references public.businesses (id) on delete set null;
alter table public.plan_events add column deleted_salon text;
alter table public.plan_invoices drop constraint plan_invoices_business_id_fkey;
alter table public.plan_invoices alter column business_id drop not null;
alter table public.plan_invoices add constraint plan_invoices_business_id_fkey
  foreign key (business_id) references public.businesses (id) on delete set null;
alter table public.plan_refunds drop constraint plan_refunds_business_id_fkey;
alter table public.plan_refunds alter column business_id drop not null;
alter table public.plan_refunds add constraint plan_refunds_business_id_fkey
  foreign key (business_id) references public.businesses (id) on delete set null;
alter table public.card_payments drop constraint card_payments_business_id_fkey;
alter table public.card_payments add constraint card_payments_business_id_fkey
  foreign key (business_id) references public.businesses (id) on delete set null;
alter table public.card_payments add column deleted_salon text;

-- 2. Deletions asked for, and how each ended. No link to the salon, so the line outlives it; once the data is deleted
-- only the code and the dates stay.
create table public.salon_deletions (
  id uuid primary key default gen_random_uuid(),
  business_id uuid,
  code text not null,
  reason text,
  -- request: asked from the console; retention: the closed salon was kept as long as Settings → Data says (Part 3.3).
  source text not null default 'request' check (source in ('request', 'retention')),
  delete_after timestamptz not null,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default clock_timestamp(),
  claimed_at timestamptz,
  ended_at timestamptz,
  outcome text check (outcome in ('deleted', 'kept', 'reopened'))
);
create unique index salon_deletions_open on public.salon_deletions (business_id) where ended_at is null;
alter table public.salon_deletions enable row level security;
revoke all on public.salon_deletions from anon, authenticated;

alter table public.owner_emails drop constraint owner_emails_kind_check;
alter table public.owner_emails add constraint owner_emails_kind_check
  check (kind in ('plan_activated', 'plan_offer', 'plan_declined', 'setup_reminder', 'account_delete_warning',
                  'payment_failed', 'billing_notice', 'salon_delete', 'salon_retention'));

-- The warning to a salon's owners (every owner login, on or off: a closed salon's are off), in their language.
create function public.warn_salon_deletion(p_business uuid, p_kind text, p_delete_on date) returns integer
language plpgsql security definer set search_path = public as $$
declare
  v_count int;
begin
  if exists (select 1 from test_salons t where t.business_id = p_business and t.test) then
    return 0;
  end if;
  insert into owner_emails (business_id, user_id, kind, data, language, created_by)
  select p_business, m.user_id, p_kind, jsonb_build_object('delete_on', p_delete_on),
         coalesce((select s.language from member_seen s where s.member_id = m.id), public.account_language(m.user_id), 'en'), auth.uid()
  from members m join auth.users u on u.id = m.user_id and u.deleted_at is null
  where m.business_id = p_business and m.role = 'owner';
  get diagnostics v_count = row_count;
  perform public.dispatch_plan_alerts();
  return v_count;
end;
$$;
revoke execute on function public.warn_salon_deletion(uuid, text, date) from public, anon, authenticated;

-- 3. Asking for it: a closed salon, a reason, its code typed. Deleted 30 days later.
create function public.admin_delete_salon_data(p_business uuid, p_reason text, p_confirm text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  b businesses;
  v_reason text := btrim(coalesce(p_reason, ''));
  v_after timestamptz := now() + interval '30 days';
  v_on date := ((now() + interval '30 days') at time zone 'Asia/Dubai')::date;
  v_emailed int;
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select * into b from businesses where id = p_business for update;
  if b.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if b.closed_at is null or b.is_demo or exists (select 1 from salon_deletions d where d.business_id = b.id and d.ended_at is null) then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  if char_length(v_reason) < 3 then
    raise exception 'reason_required' using errcode = '22023';
  end if;
  if lower(btrim(coalesce(p_confirm, ''))) <> lower(b.code) then
    raise exception 'confirm_required' using errcode = '22023';
  end if;
  insert into salon_deletions (business_id, code, reason, source, delete_after, created_by)
  values (b.id, b.code, v_reason, 'request', v_after, auth.uid());
  perform public.platform_audit_write('salon:delete_data', b.id, b.code, null,
    jsonb_build_object('reason', v_reason, 'delete_on', v_on));
  v_emailed := public.warn_salon_deletion(b.id, 'salon_delete', v_on);
  return jsonb_build_object('delete_on', v_on, 'emailed', v_emailed);
end;
$$;
revoke execute on function public.admin_delete_salon_data(uuid, text, text) from public, anon;
grant execute on function public.admin_delete_salon_data(uuid, text, text) to authenticated;

-- Keeping it after all, with a reason.
create function public.admin_keep_salon_data(p_business uuid, p_reason text)
returns void
language plpgsql security definer set search_path = public as $$
declare
  d salon_deletions;
  v_reason text := btrim(coalesce(p_reason, ''));
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if char_length(v_reason) < 3 then
    raise exception 'reason_required' using errcode = '22023';
  end if;
  update salon_deletions set ended_at = now(), outcome = 'kept'
  where business_id = p_business and ended_at is null
  returning * into d;
  if d.id is null then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  perform public.platform_audit_write('salon:keep_data', p_business, d.code,
    jsonb_build_object('delete_on', (d.delete_after at time zone 'Asia/Dubai')::date), jsonb_build_object('reason', v_reason));
end;
$$;
revoke execute on function public.admin_keep_salon_data(uuid, text) from public, anon;
grant execute on function public.admin_keep_salon_data(uuid, text) to authenticated;

-- Reopening a salon stops its deletion.
create function public.salon_reopened_keeps_data() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  d salon_deletions;
begin
  update salon_deletions set ended_at = now(), outcome = 'reopened'
  where business_id = new.id and ended_at is null
  returning * into d;
  if d.id is not null then
    perform public.platform_audit_write('salon:keep_data', new.id, d.code,
      jsonb_build_object('delete_on', (d.delete_after at time zone 'Asia/Dubai')::date), jsonb_build_object('because', 'reopened'));
  end if;
  return new;
end;
$$;
revoke execute on function public.salon_reopened_keeps_data() from public, anon, authenticated;
create trigger businesses_reopened_keeps_data after update of closed_at on public.businesses
  for each row when (old.closed_at is not null and new.closed_at is null) execute function public.salon_reopened_keeps_data();

-- What the salon's sheet shows: a deletion waiting, and when.
create function public.admin_salon_deletion(p_business uuid)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return (select jsonb_build_object('delete_on', (d.delete_after at time zone 'Asia/Dubai')::date, 'source', d.source,
                                    'reason', d.reason, 'created_at', d.created_at,
                                    'emailed', (select count(*) from owner_emails o where o.business_id = d.business_id
                                                and o.kind in ('salon_delete', 'salon_retention') and o.created_at >= d.created_at))
          from salon_deletions d where d.business_id = p_business and d.ended_at is null);
end;
$$;
revoke execute on function public.admin_salon_deletion(uuid) from public, anon;
grant execute on function public.admin_salon_deletion(uuid) to authenticated;

-- 4. The scheduled job (service role only): the deletions that are due, then each salon deleted in one step.
create function public.claim_salon_deletions()
returns table (id uuid, business_id uuid, code text)
language plpgsql security definer set search_path = public as $$
begin
  -- A salon reopened meanwhile is not deleted (the trigger above ends it; this is a second check).
  update salon_deletions d set ended_at = now(), outcome = 'reopened'
  where d.ended_at is null and d.delete_after <= now()
    and not exists (select 1 from businesses b where b.id = d.business_id and b.closed_at is not null);
  return query
    update salon_deletions d set claimed_at = now()
    where d.ended_at is null and d.delete_after <= now()
      and (d.claimed_at is null or d.claimed_at < now() - interval '30 minutes')
    returning d.id, d.business_id, d.code;
end;
$$;
revoke execute on function public.claim_salon_deletions() from public, anon, authenticated;

create function public.purge_salon(p_deletion uuid)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  d salon_deletions;
  b businesses;
  v_staff int := 0;
begin
  select * into d from salon_deletions where id = p_deletion and ended_at is null for update;
  if d.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  select * into b from businesses where id = d.business_id for update;
  if b.id is null or b.closed_at is null then
    update salon_deletions set ended_at = now(), outcome = 'reopened' where id = d.id;
    return jsonb_build_object('code', d.code, 'deleted', false);
  end if;
  perform set_config('saloqo.data_request', 'on', true);
  -- Saloqo's own money records stay, with the code; a test salon's payments stay out of the totals.
  update plan_events set deleted_salon = b.code where business_id = b.id;
  update card_payments set deleted_salon = b.code where business_id = b.id;
  if exists (select 1 from test_salons t where t.business_id = b.id and t.test) then
    insert into payment_marks (event_id, mark, reason)
    select e.id, 'test', 'Test salon; its data was deleted' from plan_events e
    where e.business_id = b.id and e.kind = 'activate'
    on conflict (event_id) do nothing;
  end if;
  -- Its staff logins (theirs only) can never sign in again and no longer carry a name.
  update auth.users u set email = 'erased-' || u.id || '@erased.staff.internal', raw_user_meta_data = '{}'::jsonb,
                          phone = null, banned_until = 'infinity', updated_at = now()
  where u.id in (select m.user_id from members m where m.business_id = b.id and m.role <> 'owner')
    and u.email like '%.staff.internal'
    and not exists (select 1 from members o where o.user_id = u.id and o.business_id <> b.id);
  get diagnostics v_staff = row_count;
  update auth.identities i set identity_data = i.identity_data || jsonb_build_object('email', 'erased-' || i.user_id || '@erased.staff.internal')
  where i.provider = 'email' and i.user_id in (select u.id from auth.users u where u.email = 'erased-' || u.id || '@erased.staff.internal');
  delete from auth.sessions s where s.user_id in (select m.user_id from members m where m.business_id = b.id and m.role <> 'owner');
  -- Earlier lines in Changes about the salon stay (what the console did), with its code in place of its name.
  if char_length(btrim(b.name)) >= 3 then
    update platform_audit set subject = case when subject = b.name then b.code else subject end,
                              before = jsonb_scrub(before, b.name, b.code), after = jsonb_scrub(after, b.name, b.code)
    where business_id = b.id;
  end if;
  -- Everything else of the salon. Rows that point at another of its rows without "delete with it" go first, the
  -- rest goes with the salon.
  delete from journal_lines where entry_id in (select j.id from journal_entries j where j.business_id = b.id);
  delete from sale_lines where sale_id in (select s.id from sales s where s.business_id = b.id);
  delete from appointment_services where appointment_id in (select a.id from appointments a where a.business_id = b.id);
  delete from service_recipe_items where service_id in (select s.id from services s where s.business_id = b.id);
  delete from purchase_bill_lines where bill_id in (select p.id from purchase_bills p where p.business_id = b.id);
  delete from delivery_lines where business_id = b.id;
  delete from deliveries where business_id = b.id;
  delete from supplier_payments where business_id = b.id;
  delete from stock_movements where business_id = b.id;
  delete from expenses where business_id = b.id;
  delete from tip_payouts where business_id = b.id;
  delete from payroll_adjustments where business_id = b.id;
  delete from payroll_lines where business_id = b.id;
  delete from compliance_documents where business_id = b.id;
  delete from services where business_id = b.id;
  delete from expense_categories where business_id = b.id;
  delete from purchase_bills where business_id = b.id;
  delete from businesses where id = b.id;
  update salon_deletions set business_id = null, reason = null, ended_at = now(), outcome = 'deleted' where id = d.id;
  insert into platform_audit (actor, action, business_id, subject, before, after)
  values (null, 'salon:data_deleted', null, d.code, null,
          jsonb_build_object('deleted_on', (now() at time zone 'Asia/Dubai')::date, 'source', d.source));
  return jsonb_build_object('code', d.code, 'deleted', true, 'staff_logins', v_staff);
end;
$$;
revoke execute on function public.purge_salon(uuid) from public, anon, authenticated;

-- 5. The console's money lists keep a deleted salon's payments, by its code.
create or replace function public.admin_payments()
returns table (id uuid, business_id uuid, salon text, code text, closed boolean, test_salon boolean, months integer,
               amount_minor bigint, currency text, paid_until date, note text, by_name text, created_at timestamptz,
               mark text, mark_reason text, marked_at timestamptz, marked_by_name text, counted boolean,
               refunded_minor bigint, method text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return query
    select e.id, e.business_id, coalesce(b.name, 'Deleted salon ' || coalesce(e.deleted_salon, '')), coalesce(b.code, e.deleted_salon),
           b.id is null or b.closed_at is not null,
           exists (select 1 from test_salons t where t.business_id = b.id and t.test),
           e.months, e.amount_minor, e.currency, e.paid_until, e.note,
           coalesce((select m.display_name from members m where m.user_id = e.created_by and m.business_id = e.business_id limit 1),
                    (select u.email::text from auth.users u where u.id = e.created_by)),
           e.created_at, pm.mark, pm.reason, pm.marked_at,
           (select coalesce((select m.display_name from members m where m.user_id = mu.id and m.display_name <> 'Deleted user'
                             order by m.created_at limit 1), mu.email::text)
            from auth.users mu where mu.id = pm.marked_by),
           public.payment_counted(e.id, e.business_id),
           public.payment_refunded(e.id),
           coalesce(e.method, case when e.note like 'Card payment (Creem%' then 'card' end)
    from plan_events e
    left join businesses b on b.id = e.business_id
    left join payment_marks pm on pm.event_id = e.id
    where e.kind = 'activate' and not coalesce(b.is_demo, false)
    order by e.created_at desc;
end;
$$;

create or replace function public.admin_plan_events(p_limit integer default 200)
returns table (id uuid, business_id uuid, salon text, kind text, months integer, amount_minor bigint, currency text,
               paid_until date, note text, by_name text, created_at timestamptz, mark text, mark_reason text,
               stack_months integer, stack_payments integer)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return query
    with paid as (
      -- One salon's payments together; a deleted salon's by its code.
      select e.id, e.business_id, coalesce(e.business_id::text, 'deleted:' || coalesce(e.deleted_salon, '')) as salon_key,
             e.created_at, e.months, e.paid_until,
             (e.created_at at time zone coalesce(b.timezone, 'Asia/Dubai'))::date as paid_on,
             lag(e.paid_until) over w as prev_until, lag(e.created_at) over w as prev_at
      from plan_events e left join businesses b on b.id = e.business_id
      where e.kind = 'activate'
      window w as (partition by coalesce(e.business_id::text, 'deleted:' || coalesce(e.deleted_salon, '')) order by e.created_at)
    ), runs as (
      select p.*, sum(case when p.prev_until is null or p.paid_on > p.prev_until
                             or exists (select 1 from plan_events x where x.business_id = p.business_id and x.kind = 'end'
                                        and x.created_at > p.prev_at and x.created_at < p.created_at)
                           then 1 else 0 end)
                    over (partition by p.salon_key order by p.created_at) as run
      from paid p
    ), stacked as (
      select r.id, sum(coalesce(r.months, 0)) over s as months, count(*) over s as payments
      from runs r
      window s as (partition by r.salon_key, r.run order by r.created_at)
    )
    select e.id, e.business_id, coalesce(b.name, 'Deleted salon ' || coalesce(e.deleted_salon, '')), e.kind::text, e.months,
           e.amount_minor, e.currency, e.paid_until, e.note,
           coalesce((select m.display_name from members m where m.user_id = e.created_by and m.business_id = e.business_id limit 1),
                    (select u.email::text from auth.users u where u.id = e.created_by)),
           e.created_at, pm.mark, pm.reason, st.months::int, st.payments::int
    from plan_events e
    left join businesses b on b.id = e.business_id
    left join payment_marks pm on pm.event_id = e.id
    left join stacked st on st.id = e.id
    order by e.created_at desc
    limit least(greatest(coalesce(p_limit, 200), 1), 1000);
end;
$$;

create or replace function public.admin_card_payments()
returns table (id uuid, salon text, code text, mode text, months integer, extra_people integer, amount_minor bigint,
               paid_minor bigint, paid_currency text, status text, order_id text, customer_email text, note text,
               created_at timestamptz, paid_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return query
    select c.id, coalesce(b.name, case when c.deleted_salon is not null then 'Deleted salon ' || c.deleted_salon end),
           coalesce(b.code, c.deleted_salon), c.mode, c.months, c.extra_people, c.amount_minor, c.paid_minor,
           c.paid_currency, c.status, c.order_id, c.customer_email, c.note, c.created_at, c.paid_at
    from card_payments c left join businesses b on b.id = c.business_id
    where c.status <> 'pending' or c.created_at > now() - interval '1 day'
    order by c.created_at desc limit 50;
end;
$$;

-- 6. Activity (Part 3.1) shows a deleted salon's plan events by its code, and the deletion itself.
create or replace function public.admin_activity(p_business uuid default null, p_limit integer default 200, p_kind text default null)
returns table (id text, kind text, business_id uuid, salon text, actor text, summary text, created_at timestamptz,
               timezone text)
language plpgsql stable security definer set search_path = public as $$
declare
  v_limit int := least(greatest(coalesce(p_limit, 200), 1), 1000);
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_kind is not null and p_kind not in ('signup', 'sign_in', 'salon', 'plan', 'payment', 'support', 'error') then
    raise exception 'invalid_setting' using errcode = '22023';
  end if;
  return query
    select a.id, a.kind, a.business_id, coalesce(b.name, a.gone), a.actor, a.summary, a.created_at,
           case when a.business_id is null then null else coalesce(b.timezone, 'Asia/Dubai') end
    from (
      -- New owner accounts; a salon page shows none (an account is not a salon's).
      (select 'u:' || u.id::text as id, 'signup'::text as kind, null::uuid as business_id,
              coalesce(public.account_name(u.id), u.email::text) as actor, 'New account'::text as summary,
              u.created_at as created_at, null::text as gone
       from auth.users u
       where (p_kind is null or p_kind = 'signup') and p_business is null
         and coalesce(u.email, '') not like '%.staff.internal'
       order by u.created_at desc limit v_limit)
      union all
      -- Owners signing in.
      (select 'a:' || h.id::text, 'sign_in', h.business_id, m.display_name,
              'Signed in' || coalesce(' (' || nullif(h.device, '') || ')', ''), h.created_at, null
       from access_history h join members m on m.id = h.member_id and m.role = 'owner'
       where (p_kind is null or p_kind = 'sign_in') and h.event = 'sign_in'
         and (p_business is null or h.business_id = p_business)
       order by h.created_at desc limit v_limit)
      union all
      -- A salon set up, closed or reopened; and the platform owner contacting its owner. Nothing else from the
      -- salon's own history.
      (select 'l:' || l.id::text, case when l.entity_type = 'owner_contact' then 'support' else 'salon' end,
              l.business_id, m.display_name, l.summary, l.created_at, null
       from audit_log l left join members m on m.id = l.actor_member_id
       where l.entity_type in ('business', 'owner_contact') and l.action in ('create', 'close', 'reopen', 'delete', 'message')
         and (p_kind is null or p_kind = case when l.entity_type = 'owner_contact' then 'support' else 'salon' end)
         and (p_business is null or l.business_id = p_business)
       order by l.created_at desc limit v_limit)
      union all
      -- Plan changes and payments. The free period every new salon starts with is its sign-up, not a change.
      (select 'p:' || e.id::text,
              case when e.kind = 'activate' and e.amount_minor is not null then 'payment' else 'plan' end,
              e.business_id,
              coalesce((select mm.display_name from members mm where mm.user_id = e.created_by and mm.business_id = e.business_id limit 1),
                       public.account_name(e.created_by)),
              case e.kind
                when 'activate' then
                  case when e.amount_minor is not null
                       then 'Payment: ' || coalesce(e.months || ' month(s), ', '') || public.fmt_money(e.amount_minor, coalesce(e.currency, 'AED'))
                       else 'Plan switched on' end
                  || coalesce(', paid until ' || e.paid_until, '') || coalesce(' · ' || nullif(e.note, ''), '')
                when 'request' then 'Asked for the plan' || coalesce(': ' || e.months || ' month(s)', '') || coalesce(' · ' || nullif(e.note, ''), '')
                when 'end' then 'Plan ended' || coalesce(': ' || nullif(e.note, ''), '')
                when 'pilot' then 'Joined the pilot' || coalesce(', free until ' || e.paid_until, '') || coalesce(' · ' || nullif(e.note, ''), '')
                when 'trial' then 'Free period' || coalesce(' until ' || e.paid_until, '') || coalesce(' · ' || nullif(e.note, ''), '')
                else 'Plan: ' || e.kind || coalesce(', until ' || e.paid_until, '') || coalesce(' · ' || nullif(e.note, ''), '')
              end,
              e.created_at, case when e.business_id is null then 'Deleted salon ' || coalesce(e.deleted_salon, '') end
       from plan_events e left join businesses sb on sb.id = e.business_id
       where (p_kind is null or p_kind = case when e.kind = 'activate' and e.amount_minor is not null then 'payment' else 'plan' end)
         and not (e.kind = 'trial' and sb.id is not null and e.created_at < sb.created_at + interval '1 hour')
         and (p_business is null or e.business_id = p_business)
       order by e.created_at desc limit v_limit)
      union all
      -- Refunds of plan payments (console Part 2.4).
      (select 'r:' || r.id::text, 'payment', r.business_id, public.account_name(r.created_by),
              'Refund: ' || public.fmt_money(r.amount_minor, r.currency) || coalesce(' · ' || nullif(r.reason, ''), ''), r.created_at,
              case when r.business_id is null then 'Deleted salon' end
       from plan_refunds r
       where (p_kind is null or p_kind = 'payment') and (p_business is null or r.business_id = p_business)
       order by r.created_at desc limit v_limit)
      union all
      -- New support conversations.
      (select 's:' || t.id::text, 'support', t.business_id, coalesce(public.account_name(t.user_id), nullif(t.name, '')),
              case when t.test then 'New support conversation (test)' else 'New support conversation' end, t.created_at, null
       from support_threads t
       where (p_kind is null or p_kind = 'support') and (p_business is null or t.business_id = p_business)
       order by t.created_at desc limit v_limit)
      union all
      -- The app's own errors.
      (select 'h:' || g.id::text, 'error', g.business_id, public.account_name(g.user_id),
              'Error: ' || g.kind || coalesce(' on ' || nullif(g.screen, ''), '') || coalesce(' · ' || left(nullif(g.detail, ''), 200), ''),
              g.created_at, null
       from health_log g
       where (p_kind is null or p_kind = 'error') and not g.ok and (p_business is null or g.business_id = p_business)
       order by g.created_at desc limit v_limit)
      union all
      -- A salon's data deleted (Part 3.2): only its code is left.
      (select 'd:' || d.id::text, 'salon', null::uuid, null::text, 'Salon data deleted: ' || d.code, d.ended_at, d.code
       from salon_deletions d
       where (p_kind is null or p_kind = 'salon') and p_business is null and d.outcome = 'deleted'
       order by d.ended_at desc limit v_limit)
    ) a
    left join businesses b on b.id = a.business_id
    order by a.created_at desc
    limit v_limit;
end;
$$;
