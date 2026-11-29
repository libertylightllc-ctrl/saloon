-- Console Part 2.5 (still-open brief of 29 Nov 2026): turning billing on, with notice.
--
-- While billing is off every open salon works, whatever its dates. Switching it on shuts, the same day, every salon
-- with no paid time, free time, pilot or "free for good" left. Console → Billing → Turn billing on now first says
-- "<n> salons will lose access today: …" and offers two ways:
--   * Give them 14 days' notice (the default): each of those salons gets 14 days of free time, its owners an email in
--     their language, and its plan history a line; then billing is on.
--   * Switch on now: typed BILLING; those salons stop the same day.
-- Either way it is one step, done on the server, and one line in Changes (how, how many, until when). Billing can no
-- longer be switched on through the general settings (admin_set_billing); switching it off is unchanged.

alter table public.owner_emails drop constraint owner_emails_kind_check;
alter table public.owner_emails add constraint owner_emails_kind_check
  check (kind in ('plan_activated', 'plan_offer', 'plan_declined', 'setup_reminder', 'account_delete_warning', 'payment_failed',
                  'billing_notice'));

-- The salons billing would shut today: open, not the demo salons, and nothing that opens them while billing is on (the
-- same rule as plan_active, without the billing switch). Test salons are listed apart.
create function public.billing_would_close() returns table (business_id uuid, name text, code text, test boolean)
language sql stable security definer set search_path = public as $$
  select b.id, b.name, b.code, exists (select 1 from test_salons t where t.business_id = b.id and t.test)
  from businesses b
  cross join lateral (select public.business_today(b.id) as today) d
  left join subscriptions s on s.business_id = b.id
  where b.closed_at is null and not b.is_demo
    and not coalesce(s.access_type = 'comp'
                     or s.free_until >= d.today
                     or (s.paid_until >= d.today and (s.grace_until is null or s.grace_until >= d.today)), false)
  order by b.name, b.id;
$$;

-- What switching billing on would do today, for the console to say before it is done.
create function public.admin_billing_preview() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v jsonb;
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select jsonb_build_object(
           'billing_enabled', (select billing_enabled from platform_settings),
           'notice_days', 14,
           'notice_until', (now() at time zone 'Asia/Dubai')::date + 14,
           'count', count(*) filter (where not w.test),
           'test_count', count(*) filter (where w.test),
           -- The first 50 by name; the console names a few and counts the rest.
           'salons', coalesce((jsonb_agg(jsonb_build_object('name', w.name, 'code', w.code) order by w.name, w.code)
                               filter (where not w.test and w.n <= 50)), '[]'))
    into v
    from (select x.*, row_number() over (partition by x.test order by x.name, x.business_id) as n
          from public.billing_would_close() x) w;
  return v;
end;
$$;

-- Switch billing on: with 14 days' notice for the salons it would shut, or now (typed BILLING).
create function public.admin_turn_billing_on(p_way text, p_confirm text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  r record;
  v_until date;
  v_salons int := 0;
  v_tests int := 0;
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_way is null or p_way not in ('notice', 'now') then
    raise exception 'invalid_setting' using errcode = '22023';
  end if;
  if p_way = 'now' and coalesce(btrim(p_confirm), '') <> 'BILLING' then
    raise exception 'confirm_required' using errcode = '22023';
  end if;
  perform 1 from platform_settings where id for update;
  if (select billing_enabled from platform_settings) then
    raise exception 'invalid_setting' using errcode = '22023';
  end if;
  for r in select * from public.billing_would_close() loop
    if r.test then v_tests := v_tests + 1; else v_salons := v_salons + 1; end if;
    if p_way = 'notice' then
      v_until := public.business_today(r.business_id) + 14;
      insert into subscriptions (business_id, paid_until, trial, access_type, free_until)
      values (r.business_id, null, false, 'trial', v_until)
      on conflict (business_id) do update set free_until = greatest(coalesce(subscriptions.free_until, excluded.free_until), excluded.free_until),
        updated_at = now();
      insert into plan_events (business_id, kind, paid_until, note, created_by)
      values (r.business_id, 'access', v_until, 'Billing switched on: 14 days'' notice, free until ' || v_until, auth.uid());
      -- Owners of real salons are told; a test salon's are not.
      if not r.test then
        insert into owner_emails (business_id, user_id, kind, data, language, created_by)
        select r.business_id, m.user_id, 'billing_notice', jsonb_build_object('until', v_until),
               coalesce((select s.language from member_seen s where s.member_id = m.id), 'en'), auth.uid()
        from members m where m.business_id = r.business_id and m.role = 'owner' and m.active and m.user_id is not null;
      end if;
    end if;
  end loop;
  update platform_settings set billing_enabled = true where id;
  perform public.platform_audit_write('billing:on', null, null, jsonb_build_object('billing_enabled', false),
    jsonb_build_object('billing_enabled', true, 'way', p_way, 'salons', v_salons, 'test_salons', v_tests,
                       'until', case when p_way = 'notice' then (now() at time zone 'Asia/Dubai')::date + 14 end));
  if p_way = 'notice' then
    perform public.dispatch_plan_alerts();
  end if;
  return jsonb_build_object('way', p_way, 'salons', v_salons, 'test_salons', v_tests);
end;
$$;

-- The general settings no longer switch billing on (only off): turning it on is admin_turn_billing_on().
create or replace function public.admin_set_billing(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_before jsonb;
  v_after jsonb;
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if lower(coalesce(p ->> 'billing_enabled', '')) in ('true', 't', 'yes', 'y', 'on', '1')
     and not (select billing_enabled from platform_settings) then
    raise exception 'invalid_setting' using errcode = '22023';
  end if;
  select jsonb_build_object('billing_enabled', billing_enabled, 'public_free_days', public_free_days,
                            'pilot_free_days', pilot_free_days, 'pilot_max_salons', pilot_max_salons)
    into v_before from platform_settings;
  begin
    update platform_settings set
      billing_enabled = coalesce((p ->> 'billing_enabled')::boolean, billing_enabled),
      public_free_days = coalesce((p ->> 'public_free_days')::int, public_free_days),
      pilot_free_days = coalesce((p ->> 'pilot_free_days')::int, pilot_free_days),
      pilot_max_salons = coalesce((p ->> 'pilot_max_salons')::int, pilot_max_salons)
    where id;
  exception when check_violation or invalid_text_representation then
    raise exception 'invalid_setting' using errcode = '22023';
  end;
  select jsonb_build_object('billing_enabled', billing_enabled, 'public_free_days', public_free_days,
                            'pilot_free_days', pilot_free_days, 'pilot_max_salons', pilot_max_salons)
    into v_after from platform_settings;
  perform public.platform_audit_write('settings', null, null, v_before, v_after);
  return v_after;
end;
$$;

revoke execute on function public.billing_would_close() from public, anon, authenticated;
revoke execute on function public.admin_billing_preview(), public.admin_turn_billing_on(text, text) from public, anon;
grant execute on function public.admin_billing_preview(), public.admin_turn_billing_on(text, text) to authenticated;
