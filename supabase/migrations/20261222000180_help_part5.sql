-- Help A to Z, Part 5: setup checks, Getting Started, and the Console's help cards (owner's brief, 20 Dec 2026;
-- plan approved 20 Dec; Parts 1–4 live 21 Dec). Read-only functions only: no table, column or existing row changes.

-- 1. The 17 setup checks for one branch: which ones fail right now. Only the salon's own setup is read, never a
--    customer. The owner sees every check; a manager the ones marked OM in the plan; front desk only yesterday's closing.
create function public.help_setup_checks_for(p_branch uuid, p_role text) returns text[]
language plpgsql stable security definer set search_path = public as $$
declare
  b branches;
  biz uuid;
  out text[] := '{}';
  yesterday date;
begin
  select * into b from branches where id = p_branch;
  if not found then return out; end if;
  biz := b.business_id;
  yesterday := public.branch_today(p_branch) - 1;

  if p_role in ('owner', 'manager') then
    if not exists (select 1 from services where business_id = biz and status = 'active') then
      out := out || 'services_none'::text;
    elsif exists (select 1 from services where business_id = biz and status = 'active' and price_minor = 0) then
      out := out || 'service_no_price'::text;
    end if;
    if not exists (select 1 from employees where branch_id = p_branch and active and erased_at is null) then
      out := out || 'staff_none'::text;
    end if;
    if coalesce(jsonb_array_length(b.opening_hours -> 'days'), 0) = 0 then out := out || 'hours_missing'::text; end if;
    if not coalesce((b.settings ->> 'online_booking')::boolean, false) then out := out || 'booking_off'::text; end if;
  end if;

  if p_role = 'owner' then
    -- A login (manager, front desk, stylist) that can open no branch. member_branches is the only way these roles get
    -- a branch (can_use_branch, migration 087); owners and accountants see every branch, so they are never flagged.
    if exists (select 1 from members m where m.business_id = biz and m.active
                 and m.role in ('manager', 'cashier', 'staff')
                 and not exists (select 1 from member_branches mb where mb.member_id = m.id)) then
      out := out || 'staff_no_branch'::text;
    end if;
    if exists (select 1 from employees where branch_id = p_branch and active and erased_at is null
                 and member_id is null) then
      out := out || 'staff_no_login'::text;
    end if;
    if not coalesce((b.settings ->> 'tax_confirmed')::boolean, false) then out := out || 'tax_unconfirmed'::text; end if;
    if nullif(btrim(b.address), '') is null or nullif(btrim(b.phone), '') is null
       or (b.vat_mode = 'on' and nullif(btrim(b.trn), '') is null) then
      out := out || 'receipt_details'::text;
    end if;
    if not coalesce((b.settings ->> 'opening_cash_set')::boolean, false) then out := out || 'opening_cash'::text; end if;
    if not b.google_review_on then out := out || 'google_review_missing'::text; end if;
    if not exists (select 1 from loyalty_settings s where s.business_id = biz and (s.stamps_on or s.points_on)
                     and (s.all_branches or exists (select 1 from loyalty_branches lb
                                                    where lb.business_id = biz and lb.branch_id = p_branch))) then
      out := out || 'loyalty_off'::text;
    end if;
    if exists (select 1 from packages p where p.business_id = biz and p.status = 'active' and not p.all_branches
                 and not exists (select 1 from package_branches pb where pb.package_id = p.id)) then
      out := out || 'package_no_branch'::text;
    end if;
    if exists (select 1 from memberships p where p.business_id = biz and p.status = 'active' and not p.all_branches
                 and not exists (select 1 from membership_branches pb where pb.membership_id = p.id)) then
      out := out || 'membership_no_branch'::text;
    end if;
    if not exists (select 1 from packages p where p.business_id = biz and p.status = 'active'
                     and (p.all_branches or exists (select 1 from package_branches pb
                                                    where pb.package_id = p.id and pb.branch_id = p_branch)))
       and not exists (select 1 from memberships p where p.business_id = biz and p.status = 'active'
                     and (p.all_branches or exists (select 1 from membership_branches pb
                                                    where pb.membership_id = p.id and pb.branch_id = p_branch))) then
      out := out || 'nothing_on_sale'::text;
    end if;
    if not public.plan_active(biz) then out := out || 'plan_inactive'::text; end if;
  end if;

  -- Yesterday had sales but was not closed (a day with no sales is not flagged).
  if p_role in ('owner', 'manager', 'cashier')
     and exists (select 1 from sales where branch_id = p_branch and business_date = yesterday)
     and not exists (select 1 from cash_closings where branch_id = p_branch and business_date = yesterday
                       and status <> 'draft') then
    out := out || 'no_closing_yesterday'::text;
  end if;
  return out;
end;
$$;
revoke execute on function public.help_setup_checks_for(uuid, text) from public, anon, authenticated;
grant execute on function public.help_setup_checks_for(uuid, text) to service_role;

-- The app's call: the signed-in person's own branch and role.
create function public.help_setup_checks(p_branch uuid) returns text[]
language plpgsql stable security definer set search_path = public as $$
declare
  m members := public.require_member(p_branch, array['owner', 'manager', 'cashier', 'staff', 'accountant']::member_role[]);
begin
  return public.help_setup_checks_for(p_branch, m.role::text);
end;
$$;
revoke execute on function public.help_setup_checks(uuid) from public, anon;
grant execute on function public.help_setup_checks(uuid) to authenticated;

-- 2. Getting Started (owner only): which steps are really done at this branch.
create function public.help_getting_started(p_branch uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  m members := public.require_member(p_branch, array['owner']::member_role[]);
  b branches;
  biz uuid;
begin
  select * into b from branches where id = p_branch;
  biz := b.business_id;
  return jsonb_build_object(
    'details', nullif(btrim(b.address), '') is not null and nullif(btrim(b.phone), '') is not null
               and coalesce(jsonb_array_length(b.opening_hours -> 'days'), 0) > 0,
    'services', exists (select 1 from services where business_id = biz and status = 'active')
                and not exists (select 1 from services where business_id = biz and status = 'active' and price_minor = 0),
    -- Active staff at this branch, with or without a login (owner, 21 Dec): the same rule as the staff_none check.
    'staff', exists (select 1 from employees where branch_id = p_branch and active and erased_at is null),
    'tax', coalesce((b.settings ->> 'tax_confirmed')::boolean, false)
           and not (b.vat_mode = 'on' and nullif(btrim(b.trn), '') is null),
    'opening_cash', coalesce((b.settings ->> 'opening_cash_set')::boolean, false),
    'opening_stock', coalesce((b.settings ->> 'opening_stock_set')::boolean, false),
    'suppliers', exists (select 1 from suppliers where business_id = biz),
    'booking', coalesce((b.settings ->> 'online_booking')::boolean, false),
    'google_review', b.google_review_url is not null,
    'first_sale', exists (select 1 from sales s where s.branch_id = p_branch and not public.sale_only_used(s.id)),
    'first_closing', exists (select 1 from cash_closings where branch_id = p_branch and status <> 'draft'),
    -- Later, not counted in "x of 11": packages or memberships on sale here, loyalty on here.
    'prepaid', not (array['nothing_on_sale'] <@ public.help_setup_checks_for(p_branch, 'owner')),
    'loyalty', not (array['loyalty_off'] <@ public.help_setup_checks_for(p_branch, 'owner')));
end;
$$;
revoke execute on function public.help_getting_started(uuid) from public, anon;
grant execute on function public.help_getting_started(uuid) to authenticated;

-- 3. The Console's help cards (platform owners only). Test salons are left out.
create function public.admin_help_stats(p_days int default 30) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  since timestamptz := now() - make_interval(days => least(greatest(coalesce(p_days, 30), 1), 90));
  day_start timestamptz := date_trunc('day', now() at time zone 'UTC') at time zone 'UTC';
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return jsonb_build_object(
    -- Questions no article matched (already masked), newest first.
    'misses', coalesce((select jsonb_agg(x order by x.at desc) from (
        select h.question, h.language, h.role, h.source, h.created_at as at
        from help_misses h where h.created_at > since
          and not public.support_is_test(false, h.business_id)
        order by h.created_at desc limit 100) x), '[]'),
    -- "Did this help? No", by article.
    'not_helped', coalesce((select jsonb_agg(x order by x.no desc, x.article) from (
        select f.article_id as article, count(*) filter (where not f.helped) as no,
               count(*) filter (where f.helped) as yes
        from help_feedback f where f.created_at > since and not public.support_is_test(false, f.business_id)
        group by f.article_id having count(*) filter (where not f.helped) > 0) x), '[]'),
    -- Ask For This Feature, by feature and country (all time: one ask per salon and feature).
    'asks', coalesce((select jsonb_agg(x order by x.salons desc, x.feature, x.country) from (
        select r.feature, coalesce(r.country_code, '') as country, count(*) as salons
        from help_feature_requests r where not public.support_is_test(false, r.business_id)
        group by r.feature, r.country_code) x), '[]'),
    -- AI use since 00:00 UTC (when Cloudflare's free day starts), per service.
    'ai_today', coalesce((select jsonb_agg(x order by x.provider) from (
        select c.provider, count(*) as calls, count(*) filter (where c.status between 200 and 299) as ok,
               count(*) filter (where c.status = 429) as refused,
               coalesce(sum(c.prompt_tokens), 0) as prompt_tokens,
               coalesce(sum(c.completion_tokens), 0) as completion_tokens,
               count(*) filter (where c.purpose = 'tip') as tips
        from support_ai_calls c where c.created_at >= day_start group by c.provider) x), '[]'));
end;
$$;
revoke execute on function public.admin_help_stats(int) from public, anon;
grant execute on function public.admin_help_stats(int) to authenticated;

-- 4. The chat's setup line: the help service reads the checks for the person who asked, at the branch they had open.
--    The app now sends that branch with the chat's context; a branch they cannot use is ignored. With no branch, a
--    salon with one branch uses it, otherwise nothing is checked.
create or replace function public.support_context(p jsonb) returns jsonb
language sql immutable set search_path = public as $$
  select coalesce(jsonb_object_agg(k, left(v, 200)), '{}'::jsonb)
  from jsonb_each_text(coalesce(p, '{}'::jsonb)) as e(k, v)
  where k in ('platform', 'version', 'language', 'screen', 'device', 'branch')
$$;

create function public.help_setup_checks_chat(p_thread uuid) returns text[]
language plpgsql stable security definer set search_path = public as $$
declare
  t support_threads;
  m members;
  v_branch uuid;
begin
  select * into t from support_threads where id = p_thread;
  if not found or t.user_id is null or t.business_id is null then return '{}'; end if;
  select * into m from members where user_id = t.user_id and business_id = t.business_id and active
    order by created_at limit 1;
  if not found then return '{}'; end if;
  if coalesce(t.context ->> 'branch', '') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    v_branch := (t.context ->> 'branch')::uuid;
  elsif (select count(*) from branches where business_id = t.business_id) = 1 then
    select id into v_branch from branches where business_id = t.business_id;
  end if;
  if v_branch is null
     or not exists (select 1 from branches where id = v_branch and business_id = t.business_id)
     or not (m.role in ('owner', 'accountant')
             or exists (select 1 from member_branches mb where mb.member_id = m.id and mb.branch_id = v_branch)) then
    return '{}';
  end if;
  return public.help_setup_checks_for(v_branch, m.role::text);
end;
$$;
revoke execute on function public.help_setup_checks_chat(uuid) from public, anon, authenticated;
grant execute on function public.help_setup_checks_chat(uuid) to service_role;
