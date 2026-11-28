-- Platform console, Part C (owner's brief, 24 Nov 2026): what the Salons list needs beyond migration 122's list.
-- C1 sort by revenue: what each salon has paid the platform (plan payments counted as in the Overview: test payments
--    and test salons left out), per currency; the console converts it to the reporting currency.
-- C2 price basis: the salon's own currency (its sales), beside the currency its plan is billed in.
-- C3 contact the owner from the card: the owner's email, the WhatsApp number only if they agreed (and since when),
--    the language they use the app in, and when they were last messaged from the console.
-- C4 a waiting plan request: when it was first asked and how many times since the last payment or ending.
-- The export (brief of 28 Nov, 2.1) also has the owner's phone number, when the owner last signed in, and the salon's
--    type (gents, ladies, or both when its branches differ).
-- "Message owner" can now be opened from any salon's card (p_about 'general'), not only when a free period or pilot
--    ends; it is logged the same way, in Changes and in the salon's history.

create function public.admin_salon_extras()
returns table (business_id uuid, local_currency text, revenue jsonb, email text, whatsapp text, whatsapp_ok_at timestamptz,
               language text, contacted_at timestamptz, request_first_at timestamptz, request_times integer,
               phone text, owner_last_sign_in_at timestamptz, mode text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return query
    with owner_of as materialized (
      select distinct on (mm.business_id) mm.business_id, mm.id, mm.user_id
      from members mm where mm.role = 'owner' order by mm.business_id, mm.created_at
    ), paid as materialized (
      select y.business_id, jsonb_agg(jsonb_build_object('currency', y.currency, 'minor', y.total) order by y.total desc) as list
      from (select e.business_id, coalesce(e.currency, 'AED') as currency, sum(e.amount_minor)::bigint as total
            from plan_events e
            where e.kind = 'activate' and e.amount_minor > 0 and public.payment_counted(e.id, e.business_id)
            group by 1, 2) y
      group by 1
    ), waiting as materialized (
      -- As the list and Coming up: a request waits until a payment or an ending comes after it.
      select e.business_id, min(e.created_at) as first_at, count(*)::int as times
      from plan_events e
      where e.kind = 'request'
        and not exists (select 1 from plan_events a where a.business_id = e.business_id and a.kind in ('activate', 'end')
                        and a.created_at > e.created_at)
      group by 1
    ), contacted as materialized (
      select p.business_id, max(p.created_at) as at from platform_audit p where p.action = 'salon:contact' group by 1
    ), modes as materialized (
      select br.business_id, string_agg(distinct br.mode::text, ', ' order by br.mode::text) as mode
      from branches br group by 1
    )
    select b.id, b.currency, coalesce(pd.list, '[]'::jsonb),
           case when u.deleted_at is null and u.email not like '%.staff.internal' then u.email::text end,
           case when u.deleted_at is null and c.whatsapp_ok then c.phone end,
           case when u.deleted_at is null and c.whatsapp_ok then c.whatsapp_ok_at end,
           coalesce(ms.language, 'en'),
           ct.at, w.first_at, coalesce(w.times, 0),
           case when u.deleted_at is null then c.phone end,
           case when u.deleted_at is null then u.last_sign_in_at end,
           md.mode
    from businesses b
    left join owner_of m on m.business_id = b.id
    left join auth.users u on u.id = m.user_id
    left join owner_contacts c on c.user_id = m.user_id
    left join member_seen ms on ms.member_id = m.id
    left join paid pd on pd.business_id = b.id
    left join waiting w on w.business_id = b.id
    left join contacted ct on ct.business_id = b.id
    left join modes md on md.business_id = b.id
    where not b.is_demo;
end;
$$;
revoke execute on function public.admin_salon_extras() from public, anon;
grant execute on function public.admin_salon_extras() to authenticated;

-- The whole list in one answer, in the list's own order, each salon with its extras.
create or replace function public.admin_salon_list() returns jsonb
language sql stable security invoker set search_path = public as $$
  select coalesce(jsonb_agg(to_jsonb(s) - 'n' || coalesce(to_jsonb(x) - 'business_id', '{}'::jsonb) order by s.n), '[]')
  from public.admin_salons() with ordinality as s (business_id, name, code, created_at, owner_name, owner_email, branches,
    paid_until, active, requested_at, requested_months, request_note, country_code, timezone, people, monthly_minor,
    plan_currency, trial, access_type, free_until, pilot_code, admin_note, staff, last_active, status, ended_on,
    owner_deleted_at, closed_at, close_note, closed_by_name, n)
  left join public.admin_salon_extras() x on x.business_id = s.business_id
$$;

-- "Message owner" from any salon (C3) as well as for an ending free period or pilot (B6). Logged before WhatsApp or
-- email opens; refused when the owner cannot be reached that way (no WhatsApp consent, no email, account deleted).
drop function public.admin_log_contact(uuid, text);
create function public.admin_log_contact(p_business uuid, p_channel text, p_about text default 'ending') returns void
language plpgsql security definer set search_path = public as $$
declare
  v_status text;
  v_until date;
  v_ok boolean;
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_channel is null or p_channel not in ('whatsapp', 'email') or p_about is null or p_about not in ('ending', 'general') then
    raise exception 'invalid_setting' using errcode = '22023';
  end if;
  if not exists (select 1 from businesses b where b.id = p_business) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if p_about = 'ending' then
    select public.salon_status(b.closed_at, s.access_type, s.free_until, s.paid_until, public.business_today(b.id)), s.free_until
      into v_status, v_until
    from businesses b join subscriptions s on s.business_id = b.id
    where b.id = p_business;
    if v_status is null or v_status not in ('free', 'pilot') then
      raise exception 'invalid_status' using errcode = '22023';
    end if;
  end if;
  select case when p_channel = 'whatsapp' then coalesce(c.whatsapp_ok, false)
              else u.email is not null and u.email not like '%.staff.internal' end
         and u.deleted_at is null
    into v_ok
  from members m join auth.users u on u.id = m.user_id
  left join owner_contacts c on c.user_id = m.user_id
  where m.business_id = p_business and m.role = 'owner'
  order by m.created_at limit 1;
  if not coalesce(v_ok, false) then
    raise exception 'invalid_setting' using errcode = '22023';
  end if;
  if p_about = 'general' then
    perform public.platform_audit_write('salon:contact', p_business, null, null, jsonb_build_object('channel', p_channel));
    perform public.write_audit(p_business, null, null, 'message', 'owner_contact', null,
      'The platform owner opened a message to the salon owner by ' || case when p_channel = 'whatsapp' then 'WhatsApp' else 'email' end);
  else
    perform public.platform_audit_write('salon:contact', p_business, null, null,
      jsonb_build_object('channel', p_channel, 'ending', v_status, 'until', v_until));
    perform public.write_audit(p_business, null, null, 'message', 'owner_contact', null,
      'The platform owner opened a message to the salon owner by ' || case when p_channel = 'whatsapp' then 'WhatsApp' else 'email' end
      || ': the ' || case when v_status = 'pilot' then 'pilot' else 'free period' end || ' ends on ' || to_char(v_until, 'YYYY-MM-DD'));
  end if;
end;
$$;
revoke execute on function public.admin_log_contact(uuid, text, text) from public, anon;
grant execute on function public.admin_log_contact(uuid, text, text) to authenticated;
