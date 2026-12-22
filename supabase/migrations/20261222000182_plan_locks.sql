-- Pricing plans, part 2 of 3 (owner's brief and answers of 22 Dec 2026): what Starter does not include.
--
-- The rule: a lock stops NEW records only. Everything already there stays readable and can be finished: packages are
-- used, gift cards spent, rewards used, refunds made, bills paid, staff clocked out. Nothing is hidden or deleted.
-- Locks apply only to a salon whose plan today is Starter. Free time, Advanced, Team and salons on the old price have
-- every feature; while the new plans are off (migration 181) nobody is locked.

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
  execute v_def;
end;
$patch$;

-- 1. The features only Advanced and Team have. Later releases add their rows (Release 4: home service, consent forms).
create table public.advanced_features (
  feature text primary key check (feature ~ '^[a-z_]{3,30}$'),
  sort int not null default 0
);
alter table public.advanced_features enable row level security;
revoke all on table public.advanced_features from public, anon, authenticated;
insert into public.advanced_features (feature, sort) values
  ('payroll', 1), ('attendance', 2), ('leave', 3), ('stock', 4), ('packages', 5), ('memberships', 6), ('loyalty', 7),
  ('gift_cards', 8), ('licences', 9), ('full_reports', 10), ('accounting', 11), ('accountant', 12);

create function public.plan_has(p_business uuid, p_feature text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.salon_plan(p_business) is distinct from 'starter'
      or not exists (select 1 from advanced_features f where f.feature = p_feature);
$$;

create function public.plan_locked(p_business uuid) returns text[]
language sql stable security definer set search_path = public as $$
  select case when public.salon_plan(p_business) = 'starter'
              then (select array_agg(f.feature order by f.sort) from advanced_features f) else '{}'::text[] end;
$$;

-- Scheduled jobs, the server, a platform owner's data request and a country change are never stopped (as gate_plan).
create function public.plan_locks_apply() returns boolean
language sql stable set search_path = public as $$
  select auth.uid() is not null
     and coalesce(current_setting('saloqo.data_request', true), '') <> 'on'
     and coalesce(current_setting('salon.plan_check', true), '') <> 'off';
$$;

create function public.gate_feature() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if public.plan_locks_apply() and not public.plan_has(new.business_id, tg_argv[0]) then
    raise exception 'plan_feature: %', tg_argv[0] using errcode = 'PT402';
  end if;
  return new;
end;
$$;

-- 2. New records of each feature.
do $$
declare
  x record;
begin
  for x in select * from (values
      ('payroll_runs', 'payroll'), ('payroll_adjustments', 'payroll'),
      ('attendance', 'attendance'),
      ('leaves', 'leave'), ('leave_types', 'leave'), ('leave_allowances', 'leave'), ('leave_adjustments', 'leave'),
      ('purchase_bills', 'stock'), ('deliveries', 'stock'), ('suppliers', 'stock'), ('stock_counts', 'stock'),
      ('packages', 'packages'), ('customer_packages', 'packages'),
      ('memberships', 'memberships'), ('customer_memberships', 'memberships'), ('membership_periods', 'memberships'),
      ('gift_cards', 'gift_cards'), ('loyalty_settings', 'loyalty'),
      ('compliance_documents', 'licences'), ('hygiene_logs', 'licences')) t (tbl, feature) loop
    execute format('create trigger %I before insert on public.%I for each row execute function public.gate_feature(%L)',
                   x.tbl || '_feature', x.tbl, x.feature);
  end loop;
end $$;

-- Only some rows of these: stock changed by hand, items other than products to sell, points and stamps added by hand,
-- and closing a month's books (every salon has month rows from the start).
create trigger stock_movements_feature before insert on public.stock_movements
  for each row when (new.reason in ('adjustment', 'opening')) execute function public.gate_feature('stock');
create trigger inventory_items_feature before insert on public.inventory_items
  for each row when (new.kind <> 'retail') execute function public.gate_feature('stock');
create trigger loyalty_entries_feature before insert on public.loyalty_entries
  for each row when (new.reason = 'added') execute function public.gate_feature('loyalty');
create trigger periods_feature before insert or update of status on public.periods
  for each row when (new.status = 'closed') execute function public.gate_feature('accounting');

-- A salary: only a new or changed amount is stopped; everything else about the person is saved.
create function public.gate_salary() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(new.base_salary_minor, 0) <> (case when tg_op = 'INSERT' then 0 else coalesce(old.base_salary_minor, 0) end)
     and public.plan_locks_apply() and not public.plan_has(new.business_id, 'payroll') then
    raise exception 'plan_feature: payroll' using errcode = 'PT402';
  end if;
  return new;
end;
$$;
create trigger employees_salary before insert or update of base_salary_minor on public.employees
  for each row execute function public.gate_salary();

-- 3. People: an accountant's login is part of Advanced; a branch on Starter or Advanced has up to 5 people who sign in,
--    so the 6th asks for Team. Also for the server functions that create logins, so it is checked for everyone. People
--    already there are never cut off.
create function public.gate_people() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_plan text;
begin
  if not new.active or coalesce(current_setting('saloqo.data_request', true), '') = 'on'
     or (tg_op = 'UPDATE' and old.active and old.role = new.role and old.default_branch_id is not distinct from new.default_branch_id) then
    return null;
  end if;
  v_plan := public.salon_plan(new.business_id);
  if new.role = 'accountant' and (tg_op = 'INSERT' or not old.active or old.role <> 'accountant')
     and not public.plan_has(new.business_id, 'accountant') then
    raise exception 'plan_feature: accountant' using errcode = 'PT402';
  end if;
  if v_plan in ('starter', 'advanced') and exists (
       select 1 from public.plan_branch_people(new.business_id) bp
       where bp.people > 5 and (bp.branch_id = new.default_branch_id
                                or (bp.ord = 1 and (new.role in ('owner', 'accountant') or new.default_branch_id is null)))) then
    raise exception 'plan_people' using errcode = 'PT402';
  end if;
  return null;
end;
$$;
create trigger members_plan after insert or update of active, role, default_branch_id on public.members
  for each row execute function public.gate_people();

-- 4. Sales on Starter: products are sold from the simple list without counting stock, and nothing new is earned.
--    Rewards and points a customer already has can still be used.
select pg_temp.patch('public.create_sale(jsonb)',
  $old$    join inventory_items i on i.id = x.item_id
    group by x.item_id, i.name, i.avg_unit_cost_minor, x.reason$old$, $new$    join inventory_items i on i.id = x.item_id
    where public.plan_has(b.business_id, 'stock')
    group by x.item_id, i.name, i.avg_unit_cost_minor, x.reason$new$,
  $old$    if ls.stamps_on then
      update sale_lines sl set stamps_earned = floor(sl.qty)::int
      from loyalty_services x
      where sl.sale_id = v_sale and x.service_id = sl.service_id and x.business_id = b.business_id
        and sl.kind = 'service' and sl.net_minor > 0 and sl.benefit is distinct from 'stamp_reward';$old$, $new$    if ls.stamps_on and public.plan_has(b.business_id, 'loyalty') then
      update sale_lines sl set stamps_earned = floor(sl.qty)::int
      from loyalty_services x
      where sl.sale_id = v_sale and x.service_id = sl.service_id and x.business_id = b.business_id
        and sl.kind = 'service' and sl.net_minor > 0 and sl.benefit is distinct from 'stamp_reward';$new$,
  $old$    if ls.points_on then
      v_points_earned :=$old$, $new$    if ls.points_on and public.plan_has(b.business_id, 'loyalty') then
      v_points_earned :=$new$);

-- A service saved on Starter keeps the products it used before, unchanged, for when the salon moves up again.
select pg_temp.patch('public.save_service(jsonb)',
  $old$  if p ? 'recipe' then$old$,
  $new$  if p ? 'recipe' and public.plan_has(v_business, 'stock') then$new$);

-- 5. No alerts about what the plan does not have. Leave answers and bills already there still tell people.
create function public.skip_locked_alert() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_feature text := case new.type
    when 'low_stock' then 'stock' when 'delivery_waiting' then 'stock'
    when 'document_due' then 'licences' when 'missed_clock_out' then 'attendance' when 'month_ready' then 'accounting' end;
begin
  if v_feature is not null and not public.plan_has(new.business_id, v_feature) then
    return null;
  end if;
  return new;
end;
$$;
create trigger notifications_plan before insert on public.notifications
  for each row execute function public.skip_locked_alert();

select pg_temp.patch('public.send_daily_digests(timestamp with time zone)',
  'where i.business_id = b.business_id) x;',
  'where i.business_id = b.business_id and public.plan_has(b.business_id, ''stock'')) x;');

-- The help chat's setup checks do not ask for what the plan does not have.
select pg_temp.patch('public.help_setup_checks_for(uuid, text)',
  'if not exists (select 1 from loyalty_settings s',
  'if public.plan_has(biz, ''loyalty'') and not exists (select 1 from loyalty_settings s',
  'if exists (select 1 from packages p where p.business_id = biz and p.status = ''active'' and not p.all_branches',
  'if public.plan_has(biz, ''packages'') and exists (select 1 from packages p where p.business_id = biz and p.status = ''active'' and not p.all_branches',
  'if exists (select 1 from memberships p where p.business_id = biz and p.status = ''active'' and not p.all_branches',
  'if public.plan_has(biz, ''memberships'') and exists (select 1 from memberships p where p.business_id = biz and p.status = ''active'' and not p.all_branches',
  'if not exists (select 1 from packages p where',
  'if public.plan_has(biz, ''packages'') and not exists (select 1 from packages p where');

-- 6. The app is told what is locked, for every role (the phone apps say "Part of Advanced" and nothing about paying).
select pg_temp.patch('public.plan_status(uuid)',
  $old$    'plan', public.salon_plan(p_business),$old$,
  $new$    'plan', public.salon_plan(p_business),
    'locked', to_jsonb(public.plan_locked(p_business)),$new$);

revoke execute on function public.plan_has(uuid, text), public.plan_locked(uuid), public.plan_locks_apply(), public.gate_feature(),
  public.gate_salary(), public.gate_people(), public.skip_locked_alert() from public, anon, authenticated;
