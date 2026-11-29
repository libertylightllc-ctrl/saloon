-- Platform console, still-open brief of 29 Nov 2026, Part 3.1: Activity shows only platform events.
--
-- Console → Activity listed every salon's own history to the Saloqo team: staff clocking in, payroll approved, cash
-- closed, sales. Those stay in each salon's own audit trail (Settings → Activity in the app); the console now gets
-- only what is the platform's business:
--   signup    a new owner account (staff logins are not sign-ups)
--   sign_in   an owner signing in (staff sign-ins say when people work: they stay in the salon's history)
--   salon     a salon set up, closed (by the console or because its owner deleted their account) or reopened
--   plan      plan changes: requests, free periods given, pilots, endings
--   payment   payments for the plan and refunds of them
--   support   a new support conversation, and the platform owner contacting a salon's owner
--   error     the app's own errors (health checks that failed)
-- The filter is on the server, so the console cannot be sent anything else. p_kind picks one of the kinds above.
-- Reads only; nothing is changed or deleted.
drop function public.admin_activity(uuid, integer);
create function public.admin_activity(p_business uuid default null, p_limit integer default 200, p_kind text default null)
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
    select a.id, a.kind, a.business_id, b.name, a.actor, a.summary, a.created_at,
           case when a.business_id is null then null else coalesce(b.timezone, 'Asia/Dubai') end
    from (
      -- New owner accounts; a salon page shows none (an account is not a salon's).
      (select 'u:' || u.id::text as id, 'signup'::text as kind, null::uuid as business_id,
              coalesce(public.account_name(u.id), u.email::text) as actor, 'New account'::text as summary,
              u.created_at as created_at
       from auth.users u
       where (p_kind is null or p_kind = 'signup') and p_business is null
         and coalesce(u.email, '') not like '%.staff.internal'
       order by u.created_at desc limit v_limit)
      union all
      -- Owners signing in.
      (select 'a:' || h.id::text, 'sign_in', h.business_id, m.display_name,
              'Signed in' || coalesce(' (' || nullif(h.device, '') || ')', ''), h.created_at
       from access_history h join members m on m.id = h.member_id and m.role = 'owner'
       where (p_kind is null or p_kind = 'sign_in') and h.event = 'sign_in'
         and (p_business is null or h.business_id = p_business)
       order by h.created_at desc limit v_limit)
      union all
      -- A salon set up, closed or reopened; and the platform owner contacting its owner. Nothing else from the
      -- salon's own history.
      (select 'l:' || l.id::text, case when l.entity_type = 'owner_contact' then 'support' else 'salon' end,
              l.business_id, m.display_name, l.summary, l.created_at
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
              e.created_at
       from plan_events e join businesses sb on sb.id = e.business_id
       where (p_kind is null or p_kind = case when e.kind = 'activate' and e.amount_minor is not null then 'payment' else 'plan' end)
         and not (e.kind = 'trial' and e.created_at < sb.created_at + interval '1 hour')
         and (p_business is null or e.business_id = p_business)
       order by e.created_at desc limit v_limit)
      union all
      -- Refunds of plan payments (console Part 2.4).
      (select 'r:' || r.id::text, 'payment', r.business_id, public.account_name(r.created_by),
              'Refund: ' || public.fmt_money(r.amount_minor, r.currency) || coalesce(' · ' || nullif(r.reason, ''), ''), r.created_at
       from plan_refunds r
       where (p_kind is null or p_kind = 'payment') and (p_business is null or r.business_id = p_business)
       order by r.created_at desc limit v_limit)
      union all
      -- New support conversations.
      (select 's:' || t.id::text, 'support', t.business_id, coalesce(public.account_name(t.user_id), nullif(t.name, '')),
              case when t.test then 'New support conversation (test)' else 'New support conversation' end, t.created_at
       from support_threads t
       where (p_kind is null or p_kind = 'support') and (p_business is null or t.business_id = p_business)
       order by t.created_at desc limit v_limit)
      union all
      -- The app's own errors.
      (select 'h:' || g.id::text, 'error', g.business_id, public.account_name(g.user_id),
              'Error: ' || g.kind || coalesce(' on ' || nullif(g.screen, ''), '') || coalesce(' · ' || left(nullif(g.detail, ''), 200), ''),
              g.created_at
       from health_log g
       where (p_kind is null or p_kind = 'error') and not g.ok and (p_business is null or g.business_id = p_business)
       order by g.created_at desc limit v_limit)
    ) a
    left join businesses b on b.id = a.business_id
    order by a.created_at desc
    limit v_limit;
end;
$$;
revoke execute on function public.admin_activity(uuid, integer, text) from public, anon;
grant execute on function public.admin_activity(uuid, integer, text) to authenticated;

-- Speed: sign-ins and the salon events, newest first, without reading every salon's history.
create index if not exists access_history_sign_in_idx on public.access_history (created_at desc) where event = 'sign_in';
create index if not exists access_history_business_idx on public.access_history (business_id, created_at desc);
create index if not exists audit_log_platform_idx on public.audit_log (created_at desc)
  where entity_type in ('business', 'owner_contact');
create index if not exists health_log_failed_idx on public.health_log (created_at desc) where not ok;
create index if not exists support_threads_created_idx on public.support_threads (created_at desc);
