-- Platform console, still-open brief of 29 Nov 2026, Part 3.3: how long a closed salon's data is kept.
--
-- Console → Settings → Data: a closed salon's data is kept for N months after it closes (default 12; 3 to 120), then
-- deleted for good as in Part 3.2. A daily job finds the salons whose time is up within 30 days, emails their owners
-- (in their language; test salons are not emailed) and sets the day: N months after closing, and never sooner than 30
-- days after the email. "Keep data" on the salon's sheet calls it off for that closing (a salon reopened and closed
-- again counts from its new closing); reopening calls it off too. The card also says where the data is stored.
-- Changing N is written in Changes with a reason; salons waiting under the old N that are no longer due wait again.

alter table public.platform_settings
  add column retention_months integer not null default 12 check (retention_months between 3 and 120),
  -- Where the database and the stored files are (the Supabase project's region); shown, not chosen here.
  add column data_region text not null default 'Seoul, South Korea (ap-northeast-2)';

-- A deletion that waited under the old setting and is no longer due under the new one.
alter table public.salon_deletions drop constraint salon_deletions_outcome_check;
alter table public.salon_deletions add constraint salon_deletions_outcome_check
  check (outcome in ('deleted', 'kept', 'reopened', 'setting_changed'));

-- The owners' warning now says how long data is kept (the retention email), and a batch can send them all at once.
drop function public.warn_salon_deletion(uuid, text, date);
create function public.warn_salon_deletion(p_business uuid, p_kind text, p_delete_on date, p_months integer default null,
                                           p_dispatch boolean default true) returns integer
language plpgsql security definer set search_path = public as $$
declare
  v_count int;
begin
  if exists (select 1 from test_salons t where t.business_id = p_business and t.test) then
    return 0;
  end if;
  insert into owner_emails (business_id, user_id, kind, data, language, created_by)
  select p_business, m.user_id, p_kind, jsonb_strip_nulls(jsonb_build_object('delete_on', p_delete_on, 'months', p_months)),
         coalesce((select s.language from member_seen s where s.member_id = m.id), public.account_language(m.user_id), 'en'), auth.uid()
  from members m join auth.users u on u.id = m.user_id and u.deleted_at is null
  where m.business_id = p_business and m.role = 'owner';
  get diagnostics v_count = row_count;
  if p_dispatch then
    perform public.dispatch_plan_alerts();
  end if;
  return v_count;
end;
$$;
revoke execute on function public.warn_salon_deletion(uuid, text, date, integer, boolean) from public, anon, authenticated;

-- The card: the setting, the region, and what waits.
create function public.data_settings() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'retention_months', s.retention_months,
    'region', s.data_region,
    'closed', (select count(*)::int from businesses b where b.closed_at is not null and not b.is_demo),
    'waiting', (select count(*)::int from salon_deletions d where d.ended_at is null),
    'next_delete_on', (select (min(d.delete_after) at time zone 'Asia/Dubai')::date from salon_deletions d where d.ended_at is null))
  from platform_settings s where s.id;
$$;
revoke execute on function public.data_settings() from public, anon, authenticated;

create function public.admin_data_settings() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return public.data_settings();
end;
$$;
revoke execute on function public.admin_data_settings() from public, anon;
grant execute on function public.admin_data_settings() to authenticated;

create function public.admin_set_retention(p_months integer, p_reason text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_before int;
  v_cancelled int := 0;
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_months is null or p_months not between 3 and 120 then
    raise exception 'invalid_setting' using errcode = '22023';
  end if;
  if v_reason is null or char_length(v_reason) < 3 then
    raise exception 'reason_required' using errcode = '22023';
  end if;
  if char_length(v_reason) > 300 then
    raise exception 'invalid_setting' using errcode = '22023';
  end if;
  select retention_months into v_before from platform_settings where id for update;
  if v_before = p_months then
    return public.data_settings();
  end if;
  update platform_settings set retention_months = p_months where id;
  -- Kept longer now: those waiting that are no longer due wait again (the daily job takes them when they are).
  update salon_deletions d set ended_at = now(), outcome = 'setting_changed'
  from businesses b
  where d.business_id = b.id and d.ended_at is null and d.claimed_at is null and d.source = 'retention'
    and b.closed_at + make_interval(months => p_months) - interval '30 days' > now();
  get diagnostics v_cancelled = row_count;
  perform public.platform_audit_write('settings:retention', null, null, jsonb_build_object('retention_months', v_before),
    jsonb_build_object('retention_months', p_months, 'reason', v_reason, 'waiting_again', v_cancelled));
  return public.data_settings();
end;
$$;
revoke execute on function public.admin_set_retention(integer, text) from public, anon;
grant execute on function public.admin_set_retention(integer, text) to authenticated;

-- Daily: closed salons whose time is up within 30 days get their day, their owners an email, Changes a line.
create function public.schedule_retention_deletions() returns integer
language plpgsql security definer set search_path = public as $$
declare
  v_months int := (select retention_months from platform_settings where id);
  b record;
  v_on timestamptz;
  v_day date;
  v_count int := 0;
begin
  perform pg_advisory_xact_lock(hashtext('retention_deletions'));
  for b in
    select x.id, x.code, x.closed_at from businesses x
    where x.closed_at is not null and not x.is_demo
      and x.closed_at + make_interval(months => v_months) - interval '30 days' <= now()
      and not exists (select 1 from salon_deletions d where d.business_id = x.id
                      and (d.ended_at is null or (d.outcome = 'kept' and d.created_at > x.closed_at)))
    order by x.closed_at
    limit 200
  loop
    v_on := greatest(b.closed_at + make_interval(months => v_months), now() + interval '30 days');
    v_day := (v_on at time zone 'Asia/Dubai')::date;
    insert into salon_deletions (business_id, code, source, delete_after) values (b.id, b.code, 'retention', v_on);
    perform public.warn_salon_deletion(b.id, 'salon_retention', v_day, v_months, false);
    insert into platform_audit (actor, action, business_id, subject, before, after)
    values (null, 'salon:delete_data', b.id, b.code, null,
            jsonb_build_object('delete_on', v_day, 'source', 'retention', 'months', v_months));
    v_count := v_count + 1;
  end loop;
  if v_count > 0 then
    perform public.dispatch_plan_alerts();
  end if;
  return v_count;
end;
$$;
revoke execute on function public.schedule_retention_deletions() from public, anon, authenticated;

select cron.schedule('retention-deletions', '50 3 * * *', $$select public.schedule_retention_deletions()$$);
