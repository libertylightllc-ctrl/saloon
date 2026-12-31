-- A salon that uses nothing new gets the same answers as before the A–Z fixes. The functions as Release 6B-1 leaves them are
-- kept here as old_…; each is asked the same question as today's, and the two answers compared, less the new facts: checkout,
-- cash counts and approvals, Home, the Summary, Cash Closing, the reports, payroll, the booking page and what Help checks.
-- This file has done its work once the fixes are live: a later change to one of these functions may retire its part.
begin;
create extension if not exists pgtap with schema extensions;
select set_config('salon.plan_check', 'off', false);
select no_plan();
grant execute on function public.branch_today(uuid) to authenticated, anon;
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000001550' || n)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated',
       'authenticated', 'az155-' || n || '@test.local', crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}', '{}'
from unnest(array['a0', 'b1', 'b2', 'b3', 'b4', 'b5', 'c0']) n;
create function pg_temp.as_user(p text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', ('00000000-0000-0000-0000-0000001550' || p)::uuid,
    'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function pg_temp.as_admin() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end $$;
create function pg_temp.as_anon() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform set_config('role', 'anon', true);
end $$;
create function pg_temp.s(p text) returns uuid language sql as $$ select nullif(current_setting('t.' || p, true), '')::uuid $$;
create function pg_temp.put(p text, v text) returns void language sql as $$ select set_config('t.' || p, v, false) $$;
select pg_temp.as_user('c0');
select pg_temp.put('b2', create_business('{"business_name":"Elsewhere 155","owner_name":"Other","mode":"gents"}') ->> 'business_id');
select pg_temp.put('br2', (select id::text from branches where business_id = pg_temp.s('b2')));
select pg_temp.as_user('a0');
select pg_temp.put('b', create_business('{"business_name":"Corner Cuts 155","owner_name":"Owner","mode":"gents","vat_mode":"off"}') ->> 'business_id');
select pg_temp.put('br', (select id::text from branches where business_id = pg_temp.s('b')));
select pg_temp.as_admin();
create function pg_temp.today() returns date language sql as $$ select public.branch_today(pg_temp.s('br')) $$;
create function pg_temp.member(p_user text, p_role text, p_name text, p_rate int default null) returns void language plpgsql as $$
declare v uuid; e uuid;
begin
  insert into members (business_id, user_id, role, display_name, username)
  values (pg_temp.s('b'), ('00000000-0000-0000-0000-0000001550' || p_user)::uuid, p_role::member_role, p_name, lower(p_name) || '155') returning id into v;
  insert into member_branches (member_id, branch_id) values (v, pg_temp.s('br'));
  if p_rate is not null then
    insert into employees (business_id, branch_id, member_id, full_name, role_title, commission_bps)
    values (pg_temp.s('b'), pg_temp.s('br'), v, p_name, 'staff', p_rate) returning id into e;
    perform set_config('t.' || lower(p_name), e::text, false);
  end if;
end $$;
select pg_temp.member('b1', 'manager', 'Mona'), pg_temp.member('b2', 'cashier', 'Dina'),
       pg_temp.member('b3', 'staff', 'Sami', 2000), pg_temp.member('b4', 'staff', 'Tariq', 1500), pg_temp.member('b5', 'accountant', 'Amal');
-- The owner is not on the staff list here: a sale nobody is named on stays nobody's.
update employees set active = false where business_id = pg_temp.s('b') and id not in (pg_temp.s('sami'), pg_temp.s('tariq'));
update branches set settings = settings || '{"staff_can_sell":true}' where id = pg_temp.s('br');
create function pg_temp.pay(p_method text, p bigint) returns jsonb language sql as $$
  select case when p = 0 then '[]'::jsonb else jsonb_build_array(jsonb_build_object('method', p_method, 'amount_minor', p)) end $$;
create function pg_temp.line(p_price bigint, p_employee text default null) returns jsonb language sql as $$
  select jsonb_build_object('kind', 'custom', 'name', 'Cut', 'unit_price_minor', p_price, 'employee_id', pg_temp.s(p_employee)) $$;
-- One sale; its key is kept. The payment covers the lines and the tip.
create function pg_temp.sell(p_key text, p_lines jsonb, p_more jsonb default '{}', p_method text default 'cash') returns void language sql as $$
  select pg_temp.put(p_key, create_sale(jsonb_build_object('branch_id', pg_temp.s('br'), 'lines', p_lines,
    'payments', pg_temp.pay(p_method, (select sum((l ->> 'unit_price_minor')::bigint)::bigint from jsonb_array_elements(p_lines) l)
                                      + coalesce((p_more ->> 'tip_minor')::bigint, 0))) || p_more) ->> 'sale_id') $$;
create function pg_temp.name_of(p uuid) returns text language sql security definer as $$ select full_name from employees where id = p $$;
-- A sale with its books, moved to an earlier day.
create function pg_temp.move(p_key text, p_days int) returns void language plpgsql security definer as $$
begin
  update sales set business_date = pg_temp.today() - p_days where id = pg_temp.s(p_key);
  update journal_entries set business_date = pg_temp.today() - p_days where source_id = pg_temp.s(p_key);
end $$;
CREATE FUNCTION public.old_create_sale(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_branch uuid := (p ->> 'branch_id')::uuid;
  m members := public.require_can(v_branch, 'sell');
  b branches;
  bu businesses;
  v_ref text := nullif(p ->> 'client_ref', '');
  v_existing sales;
  a appointments;
  v_customer customers;
  v_default_employee uuid;
  l jsonb;
  v_idx int := 0;
  v_kind text;
  v_qty numeric;
  v_name text;
  v_price bigint;
  v_service services;
  v_item inventory_items;
  v_subtotal bigint;
  v_discount bigint;
  v_net bigint;
  v_vat bigint;
  v_tax2 bigint;
  v_rate numeric;
  v_tip bigint := coalesce((p ->> 'tip_minor')::bigint, 0);
  v_total bigint;
  v_deposit bigint := 0;
  v_deposit_left bigint := 0;
  v_due bigint;
  v_paid bigint := 0;
  pay jsonb;
  v_sale uuid;
  v_number int;
  v_today date;
  v_weights bigint[];
  v_parts bigint[];
  r record;
  v_used numeric;
  v_level numeric;
  v_cost bigint := 0;
  v_cogs bigint := 0;
  v_product bigint;
  v_warnings text[] := '{}';
  v_shortages text[] := '{}';
  v_block boolean;
  v_journal jsonb := '[]';
  v_line_employee uuid;
  v_tip_employee uuid;
  v_catalog bigint;
  v_price_change bigint := 0;   -- how far prices were changed at checkout, all lines together
  v_limit int;                  -- the branch's discount limit (Controls)
  v_discount_bps int;
  v_over boolean;
  v_cap text;
  v_approvals jsonb := coalesce(p -> 'approvals', '{}');
  pr tax_country_profiles;
  v_cat text;
  v_gst numeric;
  v_code text;
  v_tax jsonb;
  v_receipt_no text;
  v_snapshot jsonb;
  v_card gift_cards;
  v_gift bigint := 0;        -- paid with a gift card
  v_gift_sold bigint := 0;   -- gift cards sold on this sale
  v_round bigint := 0;       -- cash rounding
  v_pay_count int := 0;
  v_cash_count int := 0;
  v_cards jsonb := '[]';
  gl record;
  v_card_id uuid;
  -- Release 3: packages, memberships, loyalty.
  v_pkg packages;
  v_ms memberships;
  cm customer_memberships;
  ck customer_packages;
  ci customer_package_items;
  ls loyalty_settings;
  v_loyal boolean := false;
  v_needs_customer boolean := false;
  v_pkg_value bigint := 0;     -- packages sold: their value goes to Prepaid by customers
  v_used_value bigint := 0;    -- sessions used: their value comes out of it, into income
  v_reward_line int := nullif(p #>> '{stamp_reward,line}', '')::int;
  v_points_use int := coalesce(nullif(p ->> 'points_use', '')::int, 0);
  v_points_minor bigint := 0;
  v_paid_base bigint;          -- the bill after the lines' own discounts: what the discount limit is measured on
  v_stamps_earned int := 0;
  v_points_earned int := 0;
  v_bal record;
  v_state record;
  v_period membership_periods;
  v_value bigint;
  v_start date;
  v_anchor int;
  v_until date;
  v_carry int;
  v_cp uuid;
  v_ref_id uuid;
  v_off_id uuid;
  v_from int;
  v_weights_p bigint[];
  v_ref_id_list uuid[];
  v_sessions_list int[];
  v_cat_list text[];
  v_n int;
  v_split bigint[];
  v_dsplit bigint[];
  v_k int;
  v_t jsonb;
  v_benefits jsonb;
  pl record;
  -- Release 4: the sale of a home visit.
  hv home_visits;
  v_travel bigint := 0;        -- the travel fee, as booked
  v_travel_net bigint := 0;    -- without its tax
  v_travel_full bigint := 0;   -- as the customer pays it
  v_stylist uuid;              -- who keeps the cash until it is handed in
  v_stylist_cash bigint := 0;
  -- Release 6: a pet salon, the bookings paid together, and the line's booking, pet, size and coat.
  v_pets boolean := false;
  v_group uuid[] := '{}';
  v_line_appt uuid;
  v_line_bather uuid;          -- Release 6B: the second person of a pet service
  v_line_share int;
  v_ap_groomer uuid;
  v_ap_bather uuid;
  v_shared boolean := false;   -- someone changed a share by hand
  v_tip_bather uuid;           -- the bather's part of the tip
  v_tip_bather_minor bigint := 0;
  v_pet uuid;
  v_size text;
  v_coat text;
begin
  if v_ref is not null then
    select * into v_existing from sales where client_ref = v_ref and business_id = m.business_id;
    if v_existing.id is not null then
      return jsonb_build_object('sale_id', v_existing.id, 'number', v_existing.number, 'receipt_no', v_existing.receipt_no,
        'total_minor', v_existing.total_minor, 'vat_minor', v_existing.vat_minor,
        'deposit_applied_minor', v_existing.deposit_applied_minor, 'warnings', '[]'::jsonb, 'repeated', true);
    end if;
  end if;

  select * into b from branches where id = v_branch;
  select * into bu from businesses where id = b.business_id;
  select * into pr from tax_country_profiles where country_code = bu.country_code;
  v_today := public.branch_today(v_branch);
  if m.role = 'staff' and not coalesce((b.settings ->> 'staff_can_sell')::boolean, false)
     and not public.takes_home_payment(m.id, coalesce(nullif(p ->> 'appointment_id', ''), p #>> '{appointment_ids,0}')::uuid) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  if jsonb_typeof(p -> 'appointment_ids') = 'array' and jsonb_array_length(p -> 'appointment_ids') > 0 then
    v_group := array(select distinct x::uuid from jsonb_array_elements_text(p -> 'appointment_ids') x);
    perform 1 from appointments where id = any (v_group) for update;
    -- The booking that holds the group's deposit leads, so the deposit is used on this bill.
    p := p || jsonb_build_object('appointment_id', (select id from appointments where id = any (v_group)
                                                    order by (deposit_status = 'held') desc, scheduled_at, id limit 1));
  end if;
  if nullif(p ->> 'appointment_id', '') is not null then
    select * into a from appointments where id = (p ->> 'appointment_id')::uuid and branch_id = v_branch for update;
    if a.id is null then
      raise exception 'not_found' using errcode = 'P0002';
    end if;
    if a.status not in ('booked', 'waiting', 'in_progress') then
      raise exception 'invalid_status' using errcode = '22023';
    end if;
  end if;

  if a.id is not null then
    select * into hv from home_visits where appointment_id = a.id;
    -- Several pets of one visit: the fee is on one of them.
    if hv.appointment_id is not null and cardinality(v_group) > 0 then
      hv.fee_minor := (select coalesce(sum(h.fee_minor), 0) from home_visits h where h.appointment_id = any (v_group));
    end if;
  end if;
  v_pets := b.mode::text = 'pets';
  if cardinality(v_group) > 0 then
    if a.id is null or a.group_id is null
       or (select count(*) from appointments x where x.id = any (v_group) and x.group_id = a.group_id and x.branch_id = v_branch
             and x.status in ('booked', 'waiting', 'in_progress')) <> cardinality(v_group) then
      raise exception 'invalid_group' using errcode = '22023';
    end if;
    -- A groomer's sale is in their own name, so they can't take the payment of another groomer's pet.
    if m.role = 'staff' and exists (select 1 from appointments x where x.id = any (v_group) and x.employee_id is not null
                                      and not exists (select 1 from employees e where e.member_id = m.id
                                                        and e.id in (x.employee_id, x.bather_id))) then
      raise exception 'not_allowed' using errcode = '42501';
    end if;
  end if;

  if nullif(p ->> 'customer_id', '') is not null or a.customer_id is not null then
    -- A merged customer's sale goes to the customer kept; a deleted one is not found.
    select * into v_customer from customers
    where id = public.customer_now(b.business_id, coalesce(nullif(p ->> 'customer_id', '')::uuid, a.customer_id));
    if v_customer.id is null then
      raise exception 'not_found' using errcode = 'P0002';
    end if;
  end if;

  -- Loyalty at this branch (Release 3): stamps and points that ran out are written down first, so a late job never
  -- gives old ones back.
  select * into ls from loyalty_settings where business_id = b.business_id;
  v_loyal := v_customer.id is not null and ls.business_id is not null and (ls.stamps_on or ls.points_on)
             and (ls.all_branches or exists (select 1 from loyalty_branches where business_id = b.business_id
                                             and branch_id = v_branch));
  if v_loyal then
    select * into v_bal from public.loyalty_balance(v_customer.id, v_today, true);
  else
    select 0 as stamps, 0 as points, null::date as next_stamp_expiry into v_bal;
  end if;

  v_default_employee := coalesce(nullif(p ->> 'employee_id', '')::uuid, a.employee_id,
    (select id from employees where member_id = m.id and active));
  -- A staff member's sale is always their own: the sale, every line and the tip (owner, 2026-10-19: "who is logged
  -- in, he has to only make the bill [in his name]"), whatever the app sends.
  if m.role = 'staff' then
    v_default_employee := (select id from employees where member_id = m.id and active);
    if v_default_employee is null then
      raise exception 'not_allowed' using errcode = '42501';
    end if;
  end if;
  if v_default_employee is not null
     and not exists (select 1 from employees where id = v_default_employee and branch_id = v_branch) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;

  drop table if exists _sale_lines;
  create temp table _sale_lines (
    idx int, kind sale_line_kind, service_id uuid, item_id uuid, name text, qty numeric, unit_price bigint, gross bigint,
    discount bigint default 0, net bigint default 0, vat bigint default 0, employee_id uuid,
    commission_bps int default 0, commission bigint default 0, cat text, gst numeric, item_code text, tax_codes jsonb,
    gift_card_id uuid, gift_code text,
    -- Release 3
    own_discount bigint default 0, benefit text, catalog bigint, package_id uuid, membership_id uuid,
    customer_package_id uuid, customer_package_item_id uuid, customer_membership_id uuid, membership_period_id uuid,
    value bigint, from_line int,
    pet_id uuid, pet_size text,  -- Release 6
    -- Release 6B: the line's own id, and the bather's part of it.
    id uuid default gen_random_uuid(), comm_base bigint, bather uuid, bath_bps int, bath_net bigint, bath_vat bigint,
    bath_value bigint, bath_rate int, bath_commission bigint
  ) on commit drop;

  for l in select * from jsonb_array_elements(coalesce(p -> 'lines', '[]')) loop
    v_idx := v_idx + 1;
    v_kind := coalesce(nullif(l ->> 'kind', ''), 'service');
    v_qty := coalesce((l ->> 'qty')::numeric, 1);
    if v_qty <= 0 then
      raise exception 'invalid_qty' using errcode = '22023';
    end if;
    v_line_appt := coalesce(nullif(l ->> 'appointment_id', '')::uuid, a.id);
    if v_line_appt is distinct from a.id and (v_line_appt is null or not v_line_appt = any (v_group)) then
      raise exception 'invalid_line' using errcode = '22023';
    end if;
    v_pet := null;
    v_size := null;
    v_coat := null;
    if v_pets then
      select x.pet_id, x.pet_size, x.pet_coat into v_pet, v_size, v_coat from appointments x where x.id = v_line_appt;
      if v_pet is null and nullif(l ->> 'pet_id', '') is not null then
        select x.id, x.size, x.coat into v_pet, v_size, v_coat from pets x
        where x.id = (l ->> 'pet_id')::uuid and x.customer_id = v_customer.id;
        if v_pet is null then
          raise exception 'not_found' using errcode = 'P0002';
        end if;
      end if;
      if v_line_appt is null then
        v_size := coalesce(nullif(l ->> 'pet_size', ''), v_size);
        v_coat := coalesce(nullif(l ->> 'pet_coat', ''), v_coat);
      end if;
    end if;
    if v_kind = 'service' then
      select * into v_service from services
      where id = (l ->> 'service_id')::uuid and business_id = b.business_id and status = 'active';
      if v_service.id is null then
        raise exception 'service_unavailable' using errcode = '22023';
      end if;
      v_name := v_service.name;
      v_catalog := coalesce(case when hv.appointment_id is not null then v_service.home_price_minor end, v_service.price_minor);
      if v_pets then
        select x.price_minor into v_catalog from public.pet_price(v_service.id, v_size, v_coat, hv.appointment_id is not null) x;
      end if;
      -- A service the customer booked costs what the booking showed (migration 177): the price it was booked at, not a
      -- price changed since. Only for a line the app marks as the booking's own.
      if a.id is not null and coalesce((l ->> 'booked')::boolean, false) then
        v_catalog := coalesce((select x.price_minor from appointment_services x
                               where x.appointment_id = v_line_appt and x.service_id = v_service.id
                               order by x.price_minor limit 1), v_catalog);
      end if;
      v_price := coalesce((l ->> 'price_minor')::bigint, v_catalog);
      v_item := null;
      v_cat := v_service.tax_category;
      v_gst := null;
      v_code := v_service.sac_code;
    elsif v_kind = 'retail' then
      select * into v_item from inventory_items
      where id = (l ->> 'item_id')::uuid and business_id = b.business_id and kind = 'retail' and active
        and sell_price_minor is not null;
      if v_item.id is null then
        raise exception 'item_unavailable' using errcode = '22023';
      end if;
      v_name := v_item.name;
      v_catalog := v_item.sell_price_minor;
      v_price := coalesce((l ->> 'price_minor')::bigint, v_catalog);
      v_service := null;
      v_cat := v_item.tax_category;
      v_gst := v_item.gst_rate;
      v_code := v_item.hsn_code;
    elsif v_kind = 'custom' then
      v_name := nullif(btrim(l ->> 'name'), '');
      v_price := (l ->> 'unit_price_minor')::bigint;
      if v_name is null or v_price is null or v_price < 0 then
        raise exception 'invalid_line' using errcode = '22023';
      end if;
      v_service := null;
      v_item := null;
      -- A line typed at the till: what the app says it is, else the salon's usual kind of service.
      v_cat := coalesce(nullif(l ->> 'tax_category', ''),
                        case when b.mode::text in ('ladies', 'wellness', 'pets') then 'other_service' else 'hair_service' end);
      if v_cat not in ('hair_service', 'other_service', 'product', 'exempt') then
        raise exception 'invalid_line' using errcode = '22023';
      end if;
      v_gst := case when v_cat = 'product' then 18 end;
      v_code := null;
    elsif v_kind = 'gift_card' then
      -- A gift card sold: its amount, no tax (a voucher), no stylist or commission; the card is made below.
      v_name := coalesce(nullif(btrim(l ->> 'name'), ''), 'Gift card');
      v_price := (l ->> 'unit_price_minor')::bigint;
      if v_price is null or v_price <= 0 or v_qty <> 1 then
        raise exception 'invalid_line' using errcode = '22023';
      end if;
      v_service := null;
      v_item := null;
      v_cat := 'voucher';
      v_gst := null;
      v_code := null;
    elsif v_kind = 'package' then
      -- A package sold (Release 3): its price now; the tax on its parts is worked out below.
      select * into v_pkg from packages where id = nullif(l ->> 'package_id', '')::uuid and business_id = b.business_id
        and status = 'active';
      if v_pkg.id is null or v_qty <> 1 or not public.prepaid_at_branch(v_pkg.all_branches,
           array(select branch_id from package_branches where package_id = v_pkg.id), v_branch) then
        raise exception 'package_unavailable' using errcode = '22023';
      end if;
      v_name := v_pkg.name;
      v_price := v_pkg.price_minor;
      v_service := null;
      v_item := null;
      v_cat := null;
      v_gst := null;
      v_code := null;
      v_needs_customer := true;
    elsif v_kind = 'membership' then
      -- A month of a membership paid: a new one, or the next month of the customer's own (at the price they joined at).
      v_needs_customer := true;
      cm := null;
      v_ms := null;
      if nullif(l ->> 'customer_membership_id', '') is not null then
        select * into cm from customer_memberships where id = (l ->> 'customer_membership_id')::uuid
          and business_id = b.business_id and status = 'active';
        if cm.id is null or cm.customer_id <> v_customer.id then
          raise exception 'membership_unavailable' using errcode = '22023';
        end if;
        v_name := cm.name;
        v_price := cm.monthly_price_minor;
      else
        select * into v_ms from memberships where id = nullif(l ->> 'membership_id', '')::uuid
          and business_id = b.business_id and status = 'active';
        if v_ms.id is null then
          raise exception 'membership_unavailable' using errcode = '22023';
        end if;
        if not public.prepaid_at_branch(v_ms.all_branches,
             array(select branch_id from membership_branches where membership_id = v_ms.id), v_branch) then
          raise exception 'membership_other_branch' using errcode = '22023';
        end if;
        v_name := v_ms.name;
        v_price := v_ms.monthly_price_minor;
      end if;
      if v_qty <> 1 then
        raise exception 'invalid_line' using errcode = '22023';
      end if;
      v_service := null;
      v_item := null;
      v_cat := null;
      v_gst := null;
      v_code := null;
    elsif v_kind = 'package_use' then
      -- A service done with a package session ("From Package"): no price, no tax. The package is the customer's own or
      -- shared with them, still running, for this branch; or the package sold on this same sale (package_line).
      v_needs_customer := true;
      v_from := nullif(l ->> 'package_line', '')::int;
      if v_qty <> 1 then
        raise exception 'invalid_line' using errcode = '22023';
      end if;
      if v_from is null then
        select * into ci from customer_package_items where id = nullif(l ->> 'customer_package_item_id', '')::uuid;
        select * into ck from customer_packages where id = ci.customer_package_id and business_id = b.business_id;
        if ck.id is null or ck.status <> 'active' or ck.valid_until < v_today
           or not public.prepaid_at_branch(ck.all_branches, ck.branch_ids, v_branch)
           or not (ck.customer_id = v_customer.id
                   or (ck.shareable and exists (select 1 from customer_package_users u where u.customer_package_id = ck.id
                                                and u.customer_id = v_customer.id))) then
          raise exception 'package_unavailable' using errcode = '22023';
        end if;
        select * into v_service from services where id = ci.service_id;
      else
        select * into v_service from services where id = nullif(l ->> 'service_id', '')::uuid
          and business_id = b.business_id;
        if v_service.id is null then
          raise exception 'package_unavailable' using errcode = '22023';
        end if;
      end if;
      v_name := v_service.name;
      v_price := 0;
      v_catalog := 0;
      v_item := null;
      v_cat := null;
      v_gst := null;
      v_code := null;
    elsif v_kind = 'membership_use' then
      -- A membership visit: one of its services, at a branch it covers. Whether a visit is left is checked below, after
      -- any payment on this sale.
      v_needs_customer := true;
      select * into cm from customer_memberships where id = nullif(l ->> 'customer_membership_id', '')::uuid
        and business_id = b.business_id;
      select * into v_service from services where id = nullif(l ->> 'service_id', '')::uuid
        and business_id = b.business_id;
      if cm.id is null or v_service.id is null or v_qty <> 1 or cm.customer_id <> v_customer.id
         or cm.benefit not in ('visits', 'unlimited') then
        raise exception 'membership_unavailable' using errcode = '22023';
      end if;
      -- The two reasons the front desk can act on, each its own message (the owner, 17 Dec).
      if not (v_service.id = any (cm.service_ids)) then
        raise exception 'membership_not_covered' using errcode = '22023';
      end if;
      if not public.prepaid_at_branch(cm.all_branches, cm.branch_ids, v_branch) then
        raise exception 'membership_other_branch' using errcode = '22023';
      end if;
      v_name := v_service.name;
      v_price := 0;
      v_catalog := 0;
      v_item := null;
      v_cat := null;
      v_gst := null;
      v_code := null;
    else
      raise exception 'invalid_line' using errcode = '22023';
    end if;
    if v_kind in ('service', 'retail') then
      if v_price < 0 then
        raise exception 'invalid_line' using errcode = '22023';
      end if;
      v_price_change := v_price_change + abs(round((v_price - v_catalog) * v_qty))::bigint;
    end if;
    -- Whoever did the line works at this branch (their commission and payroll follow the line).
    v_line_employee := case when v_kind in ('gift_card', 'package', 'membership') then null
                            when m.role = 'staff' then v_default_employee
                            else coalesce(nullif(l ->> 'employee_id', '')::uuid,
                                          case when cardinality(v_group) > 0 then (select x.employee_id from appointments x where x.id = v_line_appt) end,
                                          v_default_employee) end;
    -- Release 6B: a service with a bath part, at the salon: the bather of the booking, or the one named here.
    v_line_bather := null;
    v_line_share := null;
    if v_pets and hv.appointment_id is null and v_kind in ('service', 'package_use', 'membership_use', 'custom') then
      v_ap_groomer := null;
      v_ap_bather := null;
      select x.employee_id, x.bather_id into v_ap_groomer, v_ap_bather from appointments x where x.id = v_line_appt;
      if m.role = 'staff' then
        -- A sale of a shared booking keeps the booking's two people, whichever of them takes the payment.
        if v_ap_bather is not null and v_default_employee in (v_ap_groomer, v_ap_bather) then
          v_line_employee := coalesce(v_ap_groomer, v_default_employee);
        else
          v_ap_bather := null;
        end if;
      end if;
      if v_service.id is not null and v_service.bath_price_bps is not null then
        v_line_bather := case when m.role <> 'staff' and l ? 'bather_id' then nullif(l ->> 'bather_id', '')::uuid else v_ap_bather end;
        if v_line_bather is not null and not exists (select 1 from employees where id = v_line_bather and branch_id = v_branch) then
          raise exception 'not_found' using errcode = 'P0002';
        end if;
        if v_line_bather is not null then
          -- Who groomed? Named on the line, on the booking or for the whole sale; never guessed from who is signed in,
          -- and never the bather by default. The bather did it all: the same person is named for both. (A service without
          -- a bath part, such as a bath only, has one person and is never asked.)
          v_line_employee := case when m.role = 'staff'
            then coalesce(v_ap_groomer, case when l ? 'bather_id' then nullif(l ->> 'employee_id', '')::uuid end)
            else coalesce(nullif(l ->> 'employee_id', '')::uuid, case when cardinality(v_group) > 0 then v_ap_groomer end,
                          nullif(p ->> 'employee_id', '')::uuid, v_ap_groomer) end;
          if v_line_employee is null then
            raise exception 'groomer_required' using errcode = '22023';
          end if;
        end if;
        if v_line_bather = v_line_employee then
          v_line_bather := null;
        end if;
        if v_line_bather is not null then
          v_line_share := coalesce(nullif(l ->> 'bath_bps', '')::int, v_service.bath_price_bps);
          if v_line_share <> v_service.bath_price_bps then
            if m.role not in ('owner', 'manager') then
              raise exception 'manager_needed' using errcode = '42501';
            end if;
            if v_line_share not between 1 and 9999 then
              raise exception 'invalid_share' using errcode = '22023';
            end if;
            v_shared := true;
          end if;
        end if;
      end if;
    end if;
    if v_line_employee is not null
       and not exists (select 1 from employees where id = v_line_employee and branch_id = v_branch) then
      raise exception 'not_found' using errcode = 'P0002';
    end if;
    -- A membership's % off on a service it covers (Release 3): a discount on this line only, never the discount PIN.
    v_off_id := nullif(l ->> 'membership_off', '')::uuid;
    if v_off_id is not null then
      v_needs_customer := true;
      select * into cm from customer_memberships where id = v_off_id and business_id = b.business_id;
      select * into v_state from public.membership_state(v_off_id, v_today);
      if v_kind <> 'service' or cm.id is null or cm.customer_id <> v_customer.id or cm.benefit <> 'percent_off' then
        raise exception 'membership_unavailable' using errcode = '22023';
      end if;
      if v_state.state = 'held' then
        raise exception 'membership_held' using errcode = '22023';
      end if;
      if v_state.state not in ('active', 'grace') then
        raise exception 'membership_paused' using errcode = '22023';
      end if;
      if not (cm.all_services or v_service.id = any (cm.service_ids)) then
        raise exception 'membership_not_covered' using errcode = '22023';
      end if;
      if not public.prepaid_at_branch(cm.all_branches, cm.branch_ids, v_branch) then
        raise exception 'membership_other_branch' using errcode = '22023';
      end if;
    end if;
    insert into _sale_lines (idx, kind, service_id, item_id, name, qty, unit_price, gross, employee_id, cat, gst, item_code,
                             catalog, package_id, membership_id, customer_package_item_id, customer_membership_id,
                             from_line, own_discount, benefit, pet_id, pet_size, bather, bath_bps)
    values (v_idx, v_kind::sale_line_kind, v_service.id, v_item.id, v_name, v_qty, v_price, round(v_price * v_qty)::bigint,
            v_line_employee, v_cat, v_gst, v_code, v_catalog,
            case when v_kind = 'package' then v_pkg.id end,
            case when v_kind = 'membership' then v_ms.id end,
            case when v_kind = 'package_use' and v_from is null then ci.id end,
            case when v_kind in ('membership', 'membership_use') then cm.id when v_off_id is not null then v_off_id end,
            case when v_kind = 'package_use' then v_from end,
            case when v_off_id is not null then round(v_price * v_qty * cm.percent_bps / 10000.0)::bigint else 0 end,
            case when v_off_id is not null then 'membership_off' end, v_pet, v_size, v_line_bather, v_line_share);
  end loop;
  -- Release 3.1 (H 31): a new membership's joining fee, charged once with its first month, on a line of its own after
  -- the lines sent (their numbers stay as the app sent them). Taxed like the month (on the membership's services), no
  -- commission, income now (as the month), and it earns points with the rest of the bill.
  for pl in select sl.idx, ms.id as ms_id, ms.name as ms_name, ms.joining_fee_minor as fee
            from _sale_lines sl join memberships ms on ms.id = sl.membership_id
            where sl.kind = 'membership' and sl.customer_membership_id is null and ms.joining_fee_minor is not null
            order by sl.idx loop
    v_idx := v_idx + 1;
    insert into _sale_lines (idx, kind, name, qty, unit_price, gross, catalog, membership_id, from_line)
    values (v_idx, 'joining_fee', pl.ms_name, 1, pl.fee, pl.fee, pl.fee, pl.ms_id, pl.idx);
  end loop;
  -- Release 4: a package or membership the owner keeps to the salon can't pay at a home visit.
  if hv.appointment_id is not null then
    if exists (select 1 from _sale_lines u
               left join customer_package_items i on i.id = u.customer_package_item_id
               left join customer_packages k on k.id = i.customer_package_id
               left join _sale_lines f on f.idx = u.from_line
               left join packages pk on pk.id = f.package_id
               where u.kind = 'package_use' and not coalesce(k.at_home, pk.at_home, true)) then
      raise exception 'package_not_at_home' using errcode = '22023';
    end if;
    if exists (select 1 from _sale_lines u join customer_memberships x on x.id = u.customer_membership_id
               where (u.kind = 'membership_use' or u.benefit = 'membership_off') and not x.at_home) then
      raise exception 'membership_not_at_home' using errcode = '22023';
    end if;
  end if;
  if v_needs_customer and v_customer.id is null then
    raise exception 'customer_required' using errcode = '22023';
  end if;
  -- Release 3.1 (H 28): a package or a new membership is sold only to a customer with a phone, so two customers with
  -- the same name are never mixed up. A month paid on a membership already held is not asked.
  if exists (select 1 from _sale_lines where kind = 'package' or (kind = 'membership' and customer_membership_id is null))
     and coalesce(btrim(v_customer.phone), '') = '' then
    raise exception 'phone_required' using errcode = '22023';
  end if;
  -- A package line used on the same sale must be a package sold on it, for one of its services.
  if exists (select 1 from _sale_lines u where u.kind = 'package_use' and u.from_line is not null
             and not exists (select 1 from _sale_lines k join package_items pi on pi.package_id = k.package_id
                             where k.idx = u.from_line and k.kind = 'package' and pi.service_id = u.service_id)) then
    raise exception 'package_unavailable' using errcode = '22023';
  end if;

  -- The stamp card's reward on one counted service (Release 3): free, or its % off; never the discount PIN.
  if v_reward_line is not null then
    if not v_loyal or not ls.stamps_on or coalesce(v_bal.stamps, 0) < ls.stamps_needed
       or not exists (select 1 from _sale_lines sl join loyalty_services x on x.service_id = sl.service_id
                      and x.business_id = b.business_id
                      where sl.idx = v_reward_line and sl.kind = 'service' and sl.benefit is null and sl.qty = 1) then
      raise exception 'reward_unavailable' using errcode = '22023';
    end if;
    update _sale_lines set benefit = 'stamp_reward',
      own_discount = case when ls.stamp_reward = 'free_service' then gross
                          else round(gross * ls.stamp_reward_bps / 10000.0)::bigint end
    where idx = v_reward_line;
  end if;
  -- Points: whole rewards only (100 points = AED 10 off), from the minimum, spread by amount over the lines paid with
  -- money (not gift cards sold, not sessions used).
  if v_points_use <> 0 then
    if not v_loyal or not ls.points_on or v_points_use < greatest(ls.points_min, 1) or v_points_use > coalesce(v_bal.points, 0)
       or v_points_use % ls.points_reward_points <> 0 then
      raise exception 'points_unavailable' using errcode = '22023';
    end if;
    v_points_minor := (v_points_use / ls.points_reward_points)::bigint * ls.points_reward_minor;
    select array_agg(gross - own_discount order by idx) into v_weights
    from _sale_lines where kind in ('service', 'retail', 'custom', 'package', 'membership', 'joining_fee');
    if v_points_minor > coalesce((select sum(x) from unnest(v_weights) x), 0) then
      raise exception 'points_unavailable' using errcode = '22023';
    end if;
    v_parts := public.allocate_minor(v_points_minor, v_weights);
    v_k := 0;
    for pl in select idx from _sale_lines where kind in ('service', 'retail', 'custom', 'package', 'membership', 'joining_fee') order by idx loop
      v_k := v_k + 1;
      update _sale_lines set own_discount = own_discount + v_parts[v_k],
        benefit = coalesce(benefit, case when v_parts[v_k] > 0 then 'points' end)
      where idx = pl.idx;
    end loop;
  end if;
  if v_idx = 0 then
    raise exception 'lines_required' using errcode = '22023';
  end if;

  select sum(gross) into v_subtotal from _sale_lines;
  if p ? 'discount_bps' and (p ->> 'discount_bps') is not null then
    if (p ->> 'discount_bps')::int not between 0 and 10000 then
      raise exception 'invalid_discount' using errcode = '22023';
    end if;
    v_discount := round(v_subtotal * (p ->> 'discount_bps')::numeric / 10000)::bigint;
  else
    v_discount := coalesce((p ->> 'discount_minor')::bigint, 0);
  end if;
  if v_discount < 0 or v_discount > v_subtotal - (select coalesce(sum(own_discount), 0) from _sale_lines) then
    raise exception 'invalid_discount' using errcode = '22023';
  end if;
  if v_tip < 0 then
    raise exception 'invalid_tip' using errcode = '22023';
  end if;
  -- Discounts above the branch's limit (brief B2, B3): the owner any; a manager with a reason; the front desk and
  -- stylists with a manager's or the owner's PIN. A price changed at checkout: the owner; a manager with a reason; the
  -- front desk with a PIN; stylists never. Both are listed in Reports → Approvals.
  v_limit := (public.branch_control(v_branch, 'discount_limit_bps') #>> '{}')::int;
  -- Release 3: against what is left to pay after the lines' own discounts (a free reward, points, a membership's
  -- % off), so a line discount never lets a bigger typed discount through without the PIN (the owner, 17 Dec).
  v_paid_base := v_subtotal - (select coalesce(sum(own_discount), 0) from _sale_lines);
  v_over := v_discount > 0 and v_discount * 10000 > v_limit::bigint * v_paid_base;
  v_discount_bps := case when v_paid_base > 0 then ceil(v_discount * 10000.0 / v_paid_base)::int else 0 end;
  if v_over and public.role_level(m.role, 'discount') = 'reason' and length(btrim(coalesce(p ->> 'discount_reason', ''))) < 3 then
    raise exception 'reason_required' using errcode = '22023';
  end if;
  if v_price_change > 0 then
    v_cap := public.role_level(m.role, 'changePrice');
    if v_cap is null then
      raise exception 'not_allowed' using errcode = '42501';
    end if;
    if v_cap = 'reason' and length(btrim(coalesce(p ->> 'price_reason', ''))) < 3 then
      raise exception 'reason_required' using errcode = '22023';
    end if;
  end if;
  v_tip_employee := case when v_tip = 0 then null
                         when m.role = 'staff' then v_default_employee
                         else coalesce(nullif(p ->> 'tip_employee_id', '')::uuid, v_default_employee) end;
  -- Release 6B: the tip of a shared pet service, for its groomer, its bather or both. tip_employee_id: who has it, or the
  -- groomer when it is split; tip_bather_minor: the bather's part (tip_bather_id when the sale has more than one bather).
  -- On a groomer's or bather's own phone it is theirs, as today, unless one of the two is named.
  if m.role = 'staff' and v_tip > 0 and exists (select 1 from _sale_lines sl where sl.bather is not null
       and nullif(p ->> 'tip_employee_id', '')::uuid in (sl.employee_id, sl.bather)) then
    v_tip_employee := (p ->> 'tip_employee_id')::uuid;
  end if;
  v_tip_bather_minor := coalesce(nullif(p ->> 'tip_bather_minor', '')::bigint, 0);
  if v_tip_bather_minor <> 0 then
    v_tip_bather := coalesce(nullif(p ->> 'tip_bather_id', '')::uuid,
      (select min(x.bather::text)::uuid from _sale_lines x having count(distinct x.bather) = 1));
    if v_tip_bather_minor < 0 or v_tip_bather_minor > v_tip or not exists (select 1 from _sale_lines where bather = v_tip_bather) then
      raise exception 'invalid_tip_share' using errcode = '22023';
    end if;
    if v_tip_bather_minor = v_tip then
      v_tip_employee := v_tip_bather;   -- all of it
      v_tip_bather := null;
      v_tip_bather_minor := 0;
    else
      v_tip_employee := coalesce(nullif(p ->> 'tip_employee_id', '')::uuid,
                                 (select min(x.employee_id::text)::uuid from _sale_lines x where x.bather = v_tip_bather having count(distinct x.employee_id) = 1));
      if not exists (select 1 from _sale_lines where bather = v_tip_bather and employee_id = v_tip_employee) then
        raise exception 'invalid_tip_share' using errcode = '22023';
      end if;
    end if;
  end if;
  if v_tip_employee is not null and not exists (select 1 from employees where id = v_tip_employee and branch_id = v_branch) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;

  -- The tax (brief B3, tax_compute): the discount spread over the lines by amount, then each tax of the country,
  -- region and date on the lines it applies to, rounded once per receipt; added on top or contained in the prices. Added
  -- tax becomes part of each line's net, as before, so totals, the journal, commission (on net less tax) and refunds
  -- work the same way for both.
  -- Release 3: a package or a membership is taxed on parts, its price split over its services by their normal prices
  -- (× sessions for a package), the parts adding up exactly to it with the rounding on the last part (the owner,
  -- 17 Dec 2026), each in its service's tax category. Other lines are one part each, with their own discount (reward,
  -- points, membership % off); the sale's discount is then spread over all of them by amount.
  -- Release 4: the travel fee, last, as it was booked. Added here, after the discounts and points were worked out, so
  -- they never reach it. It belongs to nobody, so no commission and not in a stylist's sales, unless the owner turned
  -- "Travel fee counts for commission" on.
  if coalesce(hv.fee_minor, 0) > 0 then
    v_travel := hv.fee_minor;
    v_idx := v_idx + 1;
    insert into _sale_lines (idx, kind, name, qty, unit_price, gross, catalog, employee_id, item_code)
    values (v_idx, 'travel_fee', 'Travel Fee', 1, v_travel, v_travel, v_travel,
            case when coalesce((b.settings ->> 'travel_commission')::boolean, false)
                 then coalesce(a.employee_id, v_default_employee) end,
            (select x.item_code from _sale_lines x where x.kind = 'service' and x.item_code is not null
             order by x.gross desc, x.idx limit 1));
  end if;
  drop table if exists _tax_parts;
  create temp table _tax_parts (
    pidx int, idx int, service_id uuid, sessions int, gross bigint, discount bigint, cat text, gst numeric,
    net bigint, tax bigint, outside boolean not null default false
  ) on commit drop;
  v_k := 0;
  for pl in select * from _sale_lines order by idx loop
    if pl.kind = 'travel_fee' then
      -- Taxed as the services done, split by what they cost (a session or visit used: its usual price); or, as the
      -- branch chose, as any service of the country, or not at all.
      select array_agg(x.w order by x.cat), array_agg(x.cat order by x.cat) into v_weights_p, v_cat_list
      from (select coalesce(case when u.kind = 'service' or u.kind = 'custom' then u.cat else sv.tax_category end,
                            'hair_service') as cat,
                   sum(case when u.kind in ('service', 'custom') then u.gross else sv.price_minor end)::bigint as w
            from _sale_lines u left join services sv on sv.id = u.service_id
            where u.kind in ('service', 'package_use', 'membership_use')
               or (u.kind = 'custom' and u.cat is distinct from 'product')
            group by 1) x;
      if v_weights_p is null or coalesce(b.settings ->> 'travel_tax', 'as_services') <> 'as_services' then
        v_weights_p := array[1]::bigint[];
        v_cat_list := array[case b.settings ->> 'travel_tax' when 'none' then 'exempt' when 'standard' then 'other_service'
                            else case when b.mode::text in ('ladies', 'wellness', 'pets') then 'other_service' else 'hair_service' end end];
      end if;
      v_split := public.split_last(pl.gross, v_weights_p);
      for v_n in 1..array_length(v_weights_p, 1) loop
        v_k := v_k + 1;
        insert into _tax_parts (pidx, idx, gross, discount, cat, outside)
        values (v_k, pl.idx, v_split[v_n], 0, v_cat_list[v_n], true);
      end loop;
    elsif pl.kind in ('package', 'membership', 'joining_fee') then
      if pl.kind = 'package' then
        select array_agg(sv.price_minor * pi.sessions order by sv.name, sv.id), array_agg(sv.id order by sv.name, sv.id),
               array_agg(pi.sessions order by sv.name, sv.id), array_agg(sv.tax_category order by sv.name, sv.id)
          into v_weights_p, v_ref_id_list, v_sessions_list, v_cat_list
        from package_items pi join services sv on sv.id = pi.service_id where pi.package_id = pl.package_id;
      else
        select array_agg(sv.price_minor order by sv.name, sv.id), array_agg(sv.id order by sv.name, sv.id),
               array_agg(null::int order by sv.name, sv.id), array_agg(sv.tax_category order by sv.name, sv.id)
          into v_weights_p, v_ref_id_list, v_sessions_list, v_cat_list
        from services sv
        where sv.id = any (coalesce((select service_ids from customer_memberships where id = pl.customer_membership_id),
                                    array(select service_id from membership_services where membership_id = pl.membership_id)));
      end if;
      if v_weights_p is null then
        -- A % off membership for every service: one part, the salon's usual kind of service.
        v_weights_p := array[1]::bigint[];
        v_ref_id_list := array[null]::uuid[];
        v_sessions_list := array[null]::int[];
        v_cat_list := array[case when b.mode::text in ('ladies', 'wellness', 'pets') then 'other_service' else 'hair_service' end];
      end if;
      v_split := public.split_last(pl.gross, v_weights_p);
      v_dsplit := public.split_last(pl.own_discount, v_weights_p);
      for v_n in 1..array_length(v_weights_p, 1) loop
        v_k := v_k + 1;
        insert into _tax_parts (pidx, idx, service_id, sessions, gross, discount, cat, gst)
        values (v_k, pl.idx, v_ref_id_list[v_n], v_sessions_list[v_n], v_split[v_n], v_dsplit[v_n], v_cat_list[v_n], null);
      end loop;
    else
      v_k := v_k + 1;
      insert into _tax_parts (pidx, idx, gross, discount, cat, gst)
      values (v_k, pl.idx, pl.gross, pl.own_discount, coalesce(pl.cat, 'exempt'), pl.gst);
    end if;
  end loop;
  v_tax := public.tax_compute(v_branch, v_today,
    (select jsonb_agg(jsonb_build_object('gross', gross, 'discount', discount, 'category', cat, 'gst_rate', gst, 'outside', outside)
                      order by pidx) from _tax_parts),
    v_discount, v_tip);
  update _tax_parts xp set
    net = (v_tax #>> array['lines', (xp.pidx - 1)::text, 'net'])::bigint,
    tax = (v_tax #>> array['lines', (xp.pidx - 1)::text, 'tax'])::bigint
  where true;
  update _sale_lines sl set
    discount = x.disc, net = x.net, vat = x.tax, tax_codes = coalesce(x.codes, '[]'),
    cat = case when sl.kind in ('package', 'membership', 'joining_fee', 'travel_fee') then x.main_cat else sl.cat end
  from (select xp.idx,
               sum(xp.gross - (v_tax #>> array['lines', (xp.pidx - 1)::text, 'amount'])::bigint)::bigint as disc,
               sum(xp.net)::bigint as net, sum(xp.tax)::bigint as tax,
               (array_agg(xp.cat order by xp.gross desc, xp.pidx))[1] as main_cat,
               (select jsonb_agg(jsonb_build_object('code', c.code, 'rate', c.rate, 'amount', c.amount) order by c.code)
                from (select y ->> 'code' as code, (y ->> 'rate')::numeric as rate, sum((y ->> 'amount')::bigint) as amount
                      from _tax_parts t2, jsonb_array_elements(v_tax #> array['lines', (t2.pidx - 1)::text, 'codes']) y
                      where t2.idx = xp.idx group by 1, 2) c) as codes
        from _tax_parts xp group by xp.idx) x
  where x.idx = sl.idx;
  v_vat := (v_tax ->> 'tax')::bigint;
  select coalesce(sum((t ->> 'amount_minor')::bigint), 0) into v_tax2
  from jsonb_array_elements(v_tax -> 'taxes') t where t ->> 'ledger' = 'tax2';
  v_net := (v_tax ->> 'total_before_tip')::bigint;
  update _sale_lines sl set
    commission_bps = coalesce(e.commission_bps, 0),
    commission = round((sl.net - sl.vat) * coalesce(e.commission_bps, 0)::numeric / 10000)::bigint
  from employees e where e.id = sl.employee_id
    and sl.kind not in ('retail', 'gift_card', 'package', 'membership', 'joining_fee', 'package_use',
                        'membership_use');   -- services only
  -- A free reward: no commission, or the normal price's (its price less the tax it would carry) when the salon chose
  -- Normal Price in Loyalty.
  if v_reward_line is not null and ls.free_reward_commission = 'normal' then
    for pl in select sl.*, e.commission_bps as rate from _sale_lines sl join employees e on e.id = sl.employee_id
              where sl.idx = v_reward_line and sl.own_discount >= sl.gross loop
      v_t := public.tax_compute(v_branch, v_today,
        jsonb_build_array(jsonb_build_object('gross', pl.gross, 'category', pl.cat, 'gst_rate', pl.gst)), 0, 0);
      update _sale_lines set comm_base = (v_t #>> '{lines,0,amount}')::bigint
          - case when (v_t ->> 'inclusive')::boolean then (v_t #>> '{lines,0,tax}')::bigint else 0 end where idx = pl.idx;
      update _sale_lines set commission_bps = coalesce(pl.rate, 0),
        commission = round(((v_t #>> '{lines,0,amount}')::bigint
                            - case when (v_t ->> 'inclusive')::boolean then (v_t #>> '{lines,0,tax}')::bigint else 0 end)
                           * coalesce(pl.rate, 0)::numeric / 10000)::bigint
      where idx = pl.idx;
    end loop;
  end if;

  v_total := v_net + v_tip;
  if a.id is not null and a.deposit_status = 'held' and coalesce((p ->> 'use_deposit')::boolean, true) then
    v_deposit := least(a.deposit_minor, v_total);
    v_deposit_left := a.deposit_minor - v_deposit;
  end if;
  -- A gift card paying for part or all of the sale (not for other gift cards): its code and the amount taken off it.
  if nullif(btrim(p #>> '{gift_card,code}'), '') is not null then
    select * into v_card from gift_cards
    where business_id = b.business_id and id = public.gift_card_find(b.business_id, p #>> '{gift_card,code}')
      and upper(btrim(regexp_replace(p #>> '{gift_card,code}', '\s+', ' ', 'g'))) in (code, old_code) for update;
    if v_card.id is null or v_card.status <> 'active' then
      raise exception 'gift_card_not_found' using errcode = 'P0002';
    end if;
    if v_card.expires_on < v_today then
      raise exception 'gift_card_expired' using errcode = '22023';
    end if;
    v_gift := coalesce((p #>> '{gift_card,amount_minor}')::bigint, 0);
    if v_gift <= 0 or v_gift > v_card.balance_minor or v_gift > v_total - v_deposit
       or exists (select 1 from _sale_lines where kind = 'gift_card') then
      raise exception 'gift_card_amount' using errcode = '22023';
    end if;
  end if;
  v_due := v_total - v_deposit - v_gift;

  for pay in select * from jsonb_array_elements(coalesce(p -> 'payments', '[]')) loop
    if (pay ->> 'method') not in ('cash', 'card', 'wallet') or coalesce((pay ->> 'amount_minor')::bigint, 0) <= 0 then
      raise exception 'invalid_payment' using errcode = '22023';
    end if;
    v_paid := v_paid + (pay ->> 'amount_minor')::bigint;
    v_pay_count := v_pay_count + 1;
    v_cash_count := v_cash_count + case when pay ->> 'method' = 'cash' then 1 else 0 end;
  end loop;
  -- Cash rounding (brief B3.7): only when it is all paid in cash, in countries without the smallest coins; its own line,
  -- never part of the tax.
  if v_pay_count > 0 and v_cash_count = v_pay_count then
    v_round := public.cash_rounding_of(v_due, pr.cash_rounding_minor);
  end if;
  if v_paid <> v_due + v_round then
    raise exception 'payment_mismatch: due % paid %', v_due + v_round, v_paid using errcode = '22023';
  end if;
  -- Release 4: cash paid at a home visit is with the stylist until handed in, whoever records it. The front desk can
  -- say it is in the drawer already.
  if hv.appointment_id is not null and v_cash_count > 0
     and (m.role = 'staff' or not coalesce((p ->> 'cash_in_drawer')::boolean, false)) then
    v_stylist := coalesce(a.employee_id, v_default_employee);
    if v_stylist is null then
      raise exception 'stylist_required' using errcode = '22023';
    end if;
    select sum((x ->> 'amount_minor')::bigint) into v_stylist_cash
    from jsonb_array_elements(p -> 'payments') x where x ->> 'method' = 'cash';
  end if;
  if v_travel > 0 or v_stylist_cash > 0 then
    perform public.add_home_accounts(b.business_id);
  end if;

  update sale_counters set next_number = next_number + 1 where branch_id = v_branch
  returning next_number - 1 into v_number;
  -- Gift cards sold: a code for each, printed on the receipt.
  for gl in select idx from _sale_lines where kind = 'gift_card' order by idx loop
    update _sale_lines set gift_code = public.new_gift_card_code(b.business_id) where idx = gl.idx;
  end loop;
  select coalesce(jsonb_agg(jsonb_build_object('code', gift_code, 'amount_minor', net) order by idx), '[]')
    into v_cards from _sale_lines where kind = 'gift_card';
  -- The receipt number (brief B9) and the frozen copy of what the receipt prints (B2.6).
  v_receipt_no := public.next_receipt_no(v_branch, 'sale', v_today);
  v_snapshot := public.tax_snapshot_of(v_branch, v_tax, v_receipt_no, v_today)
    || jsonb_build_object('cash_rounding', v_round, 'gift_card', v_gift, 'deposit', v_deposit,
                          'gift_card_code', v_card.code, 'gift_cards_sold', v_cards);

  insert into sales (business_id, branch_id, number, business_date, customer_id, customer_name, appointment_id,
                     employee_id, subtotal_minor, discount_minor, vat_minor, tip_minor, tip_bather_id, tip_bather_minor, tip_employee_id,
                     total_minor, deposit_applied_minor, vat_mode, tax_rate_bps, tax_inclusive, tax2_name, tax2_rate_bps,
                     tax2_minor, note, client_ref,
                     created_by, receipt_no, tax_snapshot, cash_rounding_minor, gift_card_id, gift_card_minor)
  values (b.business_id, v_branch, v_number, v_today, v_customer.id,
          coalesce(v_customer.name, a.customer_name), a.id, v_default_employee, v_subtotal + v_travel,
          -- Every discount on the receipt: the sale's and each line's own (rewards, points, membership % off).
          (v_tax ->> 'discount')::bigint, v_vat, v_tip, v_tip_bather, v_tip_bather_minor,
          v_tip_employee,
          v_total, v_deposit, case when v_tax ->> 'mode' = 'tax' then 'on' else 'off' end::vat_mode,
          -- The older columns, for screens that read them: the first tax's rate and the second tax.
          coalesce((select (t ->> 'rate')::numeric * 100 from jsonb_array_elements(v_tax -> 'taxes') t
                    where t ->> 'ledger' = 'tax1' limit 1), 0),
          (v_tax ->> 'inclusive')::boolean,
          (select left(t #>> '{label,en}', 20) from jsonb_array_elements(v_tax -> 'taxes') t where t ->> 'ledger' = 'tax2' limit 1),
          coalesce((select (t ->> 'rate')::numeric * 100 from jsonb_array_elements(v_tax -> 'taxes') t
                    where t ->> 'ledger' = 'tax2' limit 1), 0),
          v_tax2,
          nullif(btrim(p ->> 'note'), ''), v_ref, m.id, v_receipt_no, null, v_round, v_card.id, v_gift)
  returning id into v_sale;

  -- Packages sold (Release 3): the customer's copy, with each part's value and tax as taxed above.
  for pl in select * from _sale_lines where kind = 'package' order by idx loop
    select * into v_pkg from packages where id = pl.package_id;
    insert into customer_packages (business_id, branch_id, package_id, customer_id, sale_id, name, paid_minor, tax_minor,
                                   value_minor, starts_on, valid_until, shareable, all_branches, branch_ids, created_by, terms, at_home)
    values (b.business_id, v_branch, v_pkg.id, v_customer.id, v_sale, pl.name, pl.net, pl.vat, pl.net - pl.vat, v_today,
            public.package_valid_until(v_today, v_pkg.valid_months), v_pkg.shareable, v_pkg.all_branches,
            array(select branch_id from package_branches where package_id = v_pkg.id), m.id, v_pkg.terms, v_pkg.at_home)
    returning id into v_cp;
    insert into customer_package_items (customer_package_id, service_id, name, sessions, value_minor, tax_minor, tax_codes, sizes)
    select v_cp, tp2.service_id, sv.name, tp2.sessions, tp2.net - tp2.tax, tp2.tax,
           coalesce(v_tax #> array['lines', (tp2.pidx - 1)::text, 'codes'], '[]'),
           (select pi.sizes from package_items pi where pi.package_id = pl.package_id and pi.service_id = tp2.service_id)
    from _tax_parts tp2 join services sv on sv.id = tp2.service_id where tp2.idx = pl.idx;
    update _sale_lines set customer_package_id = v_cp where idx = pl.idx;
    v_pkg_value := v_pkg_value + pl.net - pl.vat;
  end loop;

  -- Memberships paid: a new one starts today (its day is the day each month starts); the next month of one already held
  -- starts on its due date, keeping its day, or today with a new day when more than a month late. Visits: the month's,
  -- plus up to one month's unused visits when carry over is on.
  for pl in select * from _sale_lines where kind = 'membership' order by idx loop
    if pl.customer_membership_id is null then
      select * into v_ms from memberships where id = pl.membership_id;
      v_anchor := extract(day from v_today)::int;
      insert into customer_memberships (business_id, branch_id, membership_id, customer_id, name, monthly_price_minor,
        benefit, visits_per_month, value_per_visit_minor, percent_bps, all_services, service_ids, grace_days, carry_over,
        all_branches, branch_ids, anchor_day, starts_on, paid_until, created_by, terms, daily_limit, joining_fee_minor,
        min_months, max_pause_days, at_home)
      values (b.business_id, v_branch, v_ms.id, v_customer.id, v_ms.name, v_ms.monthly_price_minor, v_ms.benefit,
        v_ms.visits_per_month, v_ms.value_per_visit_minor, v_ms.percent_bps, v_ms.all_services,
        array(select service_id from membership_services where membership_id = v_ms.id), v_ms.grace_days, v_ms.carry_over,
        v_ms.all_branches, array(select branch_id from membership_branches where membership_id = v_ms.id),
        v_anchor, v_today, v_today, m.id, v_ms.terms, v_ms.daily_limit, v_ms.joining_fee_minor, v_ms.min_months,
        v_ms.max_pause_days, v_ms.at_home)
      returning * into cm;
      v_start := v_today;
      v_until := public.plan_end(v_today, v_anchor, 1);
    else
      select * into cm from customer_memberships where id = pl.customer_membership_id for update;
      if v_today >= public.plan_end(cm.paid_until, cm.anchor_day, 1) then
        v_anchor := extract(day from v_today)::int;
        v_start := v_today;
        v_until := public.plan_end(v_today, v_anchor, 1);
        update customer_memberships set anchor_day = v_anchor where id = cm.id;
      else
        v_start := cm.paid_until;
        v_until := public.plan_end(cm.paid_until, cm.anchor_day, 1);
      end if;
    end if;
    v_carry := 0;
    if cm.benefit = 'visits' and cm.carry_over then
      select least(cm.visits_per_month, greatest(visits_allowed - visits_used, 0)) into v_carry
      from membership_periods where customer_membership_id = cm.id and not refunded and ends_on = v_start
      order by starts_on desc limit 1;
    end if;
    insert into membership_periods (customer_membership_id, business_id, starts_on, ends_on, sale_id, paid_minor,
                                    tax_minor, value_minor, visits_allowed)
    values (cm.id, b.business_id, v_start, v_until, v_sale, pl.net, pl.vat, pl.net - pl.vat,
            case when cm.benefit = 'visits' then cm.visits_per_month + coalesce(v_carry, 0) end)
    returning * into v_period;
    update customer_memberships set paid_until = v_until where id = cm.id;
    update _sale_lines set customer_membership_id = cm.id, membership_period_id = v_period.id where idx = pl.idx;
    update _sale_lines set customer_membership_id = cm.id where kind = 'joining_fee' and from_line = pl.idx;
  end loop;

  -- Sessions used: one each, worth its exact share of the part's value (the last takes what is left), moved from
  -- Prepaid by customers into income; a package with nothing left is used up.
  for pl in select * from _sale_lines where kind = 'package_use' order by idx loop
    if pl.from_line is not null then
      select i.* into ci from customer_package_items i
      join _sale_lines k on k.customer_package_id = i.customer_package_id
      where k.idx = pl.from_line and i.service_id = pl.service_id for update of i;
    else
      select * into ci from customer_package_items where id = pl.customer_package_item_id for update;
    end if;
    if ci.sizes is not null and (pl.pet_size is null or not pl.pet_size = any (ci.sizes)) then
      raise exception 'package_size' using errcode = '22023';
    end if;
    if ci.id is null or ci.sessions - ci.used - ci.refunded - ci.expired < 1 then
      raise exception 'no_sessions_left' using errcode = '22023';
    end if;
    v_value := public.session_value(ci.value_minor, ci.sessions, ci.used + ci.refunded + ci.expired + 1);
    update customer_package_items set used = used + 1, used_value_minor = used_value_minor + v_value where id = ci.id;
    if not exists (select 1 from customer_package_items where customer_package_id = ci.customer_package_id
                   and sessions - used - refunded - expired > 0) then
      update customer_packages set status = 'used_up', ended_on = v_today where id = ci.customer_package_id;
    end if;
    update _sale_lines set customer_package_id = ci.customer_package_id, customer_package_item_id = ci.id,
      service_id = ci.service_id, value = v_value
    where idx = pl.idx;
    v_used_value := v_used_value + v_value;
  end loop;

  -- Membership visits, after any payment on this sale: a running or grace month with a visit left (Visits), or any
  -- number (Unlimited). Commission value: the month's value ÷ its visits, or the value per visit.
  for pl in select * from _sale_lines where kind = 'membership_use' order by idx loop
    select * into cm from customer_memberships where id = pl.customer_membership_id for update;
    select * into v_state from public.membership_state(cm.id, v_today);
    if v_state.state = 'held' then
      raise exception 'membership_held' using errcode = '22023';
    end if;
    if v_state.state not in ('active', 'grace') then
      raise exception 'membership_paused' using errcode = '22023';
    end if;
    select * into v_period from membership_periods where id = v_state.period_id for update;
    if cm.benefit = 'visits' then
      if v_period.visits_used >= v_period.visits_allowed then
        raise exception 'no_visits_left' using errcode = '22023';
      end if;
      update membership_periods set visits_used = visits_used + 1 where id = v_period.id;
      v_value := v_period.value_minor / cm.visits_per_month;
    else
      -- Release 3.1 (H 31): the plan's visits a day, counting today's earlier sales and this one's lines before it
      -- (a visit returned by mistake does not count).
      if cm.daily_limit is not null
         and (select count(*) from sale_lines u join sales sa on sa.id = u.sale_id
              where u.customer_membership_id = cm.id and u.kind = 'membership_use' and u.returned_on is null
                and sa.business_date = v_today)
             + (select count(*) from _sale_lines u where u.kind = 'membership_use' and u.customer_membership_id = cm.id
                and u.idx < pl.idx) >= cm.daily_limit then
        raise exception 'daily_limit' using errcode = '22023';
      end if;
      v_value := cm.value_per_visit_minor;
    end if;
    update _sale_lines set membership_period_id = v_period.id, value = v_value where idx = pl.idx;
  end loop;
  -- Commission on a session or visit: the stylist's rate on its value, to whoever did it, now (not at the sale).
  update _sale_lines sl set
    commission_bps = coalesce(e.commission_bps, 0),
    commission = round(coalesce(sl.value, 0) * coalesce(e.commission_bps, 0)::numeric / 10000)::bigint
  from employees e where e.id = sl.employee_id and sl.kind in ('package_use', 'membership_use');
  -- Release 6B: the bather's part, rounded down; the groomer has the rest. The line keeps the commission of both.
  update _sale_lines sl set
    bath_vat = x.vat, bath_net = x.ex + x.vat, bath_value = x.val, bath_rate = x.rate,
    bath_commission = round(x.base * x.rate::numeric / 10000)::bigint,
    commission = round((x.whole - x.base) * sl.commission_bps::numeric / 10000)::bigint + round(x.base * x.rate::numeric / 10000)::bigint
  from (select y.idx, floor((y.net - y.vat) * y.bath_bps / 10000.0)::bigint as ex, floor(y.vat * y.bath_bps / 10000.0)::bigint as vat,
               floor(y.value * y.bath_bps / 10000.0)::bigint as val, coalesce(e.commission_bps, 0) as rate, w.whole,
               floor(w.whole * y.bath_bps / 10000.0)::bigint as base
        from _sale_lines y join employees e on e.id = y.bather
        cross join lateral (select case when y.kind in ('package_use', 'membership_use') then coalesce(y.value, 0)
                                        else coalesce(y.comm_base, y.net - y.vat) end as whole) w) x
  where x.idx = sl.idx;

  -- Gift cards sold: one card per line.
  for gl in select idx, net, gift_code from _sale_lines where kind = 'gift_card' order by idx loop
    insert into gift_cards (business_id, branch_id, code, initial_minor, balance_minor, sale_id, customer_id, created_by,
                            from_name, recipient_name, message, expires_on)
    values (b.business_id, v_branch, gl.gift_code, gl.net, gl.net, v_sale, v_customer.id, m.id,
            nullif(left(btrim(p #>> array['lines', (gl.idx - 1)::text, 'gift', 'from']), 60), ''),
            nullif(left(btrim(p #>> array['lines', (gl.idx - 1)::text, 'gift', 'to']), 60), ''),
            nullif(left(btrim(p #>> array['lines', (gl.idx - 1)::text, 'gift', 'message']), 200), ''),
            public.package_valid_until(v_today, bu.gift_card_months))
    returning id into v_card_id;
    update _sale_lines set gift_card_id = v_card_id where idx = gl.idx;
  end loop;
  if v_gift > 0 then
    update gift_cards set balance_minor = balance_minor - v_gift where id = v_card.id;
    insert into gift_card_uses (gift_card_id, business_id, sale_id, amount_minor, created_by)
    values (v_card.id, b.business_id, v_sale, -v_gift, m.id);
  end if;

  if v_over then
    if public.role_level(m.role, 'discount') = 'limit' then
      perform public.use_approval(nullif(v_approvals ->> 'discount', '')::uuid, m.id, v_branch, 'discount', v_discount_bps,
                                  v_limit, 'sale', v_sale);
    else
      perform public.log_approval(m.id, v_branch, 'discount', v_discount_bps, v_limit, p ->> 'discount_reason', 'sale',
                                  v_sale);
    end if;
  end if;
  if v_price_change > 0 then
    if v_cap = 'pin' then
      perform public.use_approval(nullif(v_approvals ->> 'price_change', '')::uuid, m.id, v_branch, 'price_change',
                                  v_price_change, null, 'sale', v_sale);
    else
      perform public.log_approval(m.id, v_branch, 'price_change', v_price_change, null, p ->> 'price_reason', 'sale',
                                  v_sale);
    end if;
  end if;

  insert into sale_lines (id, sale_id, kind, service_id, item_id, name_snapshot, qty, unit_price_minor, discount_minor,
                          net_minor, vat_minor, employee_id, commission_bps, commission_minor, tax_category, tax_codes,
                          item_code, gift_card_id, customer_package_id, customer_package_item_id, customer_membership_id,
                          membership_period_id, value_minor, benefit, pet_id)
  select id, v_sale, kind, service_id, item_id, name, qty, unit_price, discount, net, vat, employee_id, commission_bps, commission,
         case when kind in ('package_use', 'membership_use') then null else cat end, tax_codes,
         case when coalesce(pr.item_codes, false) then item_code end, gift_card_id, customer_package_id,
         customer_package_item_id, customer_membership_id, membership_period_id, value, benefit, pet_id
  from _sale_lines order by idx;

  insert into sale_line_shares (sale_line_id, business_id, employee_id, share_bps, net_minor, vat_minor, value_minor, commission_bps, commission_minor)
  select id, b.business_id, bather, bath_bps, bath_net, bath_vat, bath_value, bath_rate, bath_commission
  from _sale_lines where bather is not null;
  if v_shared then
    perform public.write_audit(b.business_id, v_branch, m.id, 'update', 'sale', v_sale, 'Changed the bather''s share of a service',
      null, (select jsonb_agg(jsonb_build_object('service', name, 'bather_id', bather, 'share_bps', bath_bps)) from _sale_lines where bather is not null));
  end if;
  if v_stylist_cash > 0 then
    insert into stylist_cash (business_id, branch_id, employee_id, sale_id, amount_minor, business_date)
    values (b.business_id, v_branch, v_stylist, v_sale, v_stylist_cash, v_today);
  end if;
  insert into sale_payments (sale_id, method, amount_minor)
  select v_sale, (x ->> 'method')::payment_method, (x ->> 'amount_minor')::bigint
  from jsonb_array_elements(coalesce(p -> 'payments', '[]')) x;

  -- Stock: recipe use for services, the item itself for retail. Shortage warns, or blocks when the branch
  -- setting says so.
  v_block := coalesce((b.settings ->> 'block_insufficient_stock')::boolean, false);
  for r in
    select x.item_id, i.name, i.avg_unit_cost_minor, x.reason, sum(x.used) as used
    from (select ri.item_id, 'service_use'::stock_reason as reason, ri.qty * sl.qty as used
          from _sale_lines sl join service_recipe_items ri on ri.service_id = sl.service_id
          union all
          select sl.item_id, 'retail_sale'::stock_reason, sl.qty from _sale_lines sl where sl.kind = 'retail') x
    join inventory_items i on i.id = x.item_id
    where public.plan_has(b.business_id, 'stock')
    group by x.item_id, i.name, i.avg_unit_cost_minor, x.reason
  loop
    insert into stock_levels (item_id, branch_id, qty) values (r.item_id, v_branch, 0) on conflict do nothing;
    select qty into v_level from stock_levels where item_id = r.item_id and branch_id = v_branch for update;
    if v_level < r.used then
      v_shortages := v_shortages || r.name;
    end if;
    update stock_levels set qty = qty - r.used where item_id = r.item_id and branch_id = v_branch;
    insert into stock_movements (business_id, branch_id, item_id, qty_delta, reason, unit_cost_minor, ref_type, ref_id,
                                 created_by)
    values (b.business_id, v_branch, r.item_id, -r.used, r.reason, r.avg_unit_cost_minor, 'sale', v_sale, m.id);
    if r.reason = 'retail_sale' then
      v_cogs := v_cogs + round(r.used * r.avg_unit_cost_minor)::bigint;
    else
      v_cost := v_cost + round(r.used * r.avg_unit_cost_minor)::bigint;
    end if;
  end loop;
  if array_length(v_shortages, 1) > 0 then
    if v_block then
      raise exception 'insufficient_stock: %', array_to_string(v_shortages, ', ') using errcode = '22023';
    end if;
    v_warnings := v_warnings || ('low_stock: ' || array_to_string(v_shortages, ', '));
  end if;

  select coalesce(jsonb_agg(jsonb_build_object('account', case when v_stylist_cash > 0 and x ->> 'method' = 'cash'
                                                               then 'stylist_cash'
                                                               else public.method_account((x ->> 'method')::payment_method) end,
                                               'debit', (x ->> 'amount_minor')::bigint)), '[]')
    into v_journal
  from jsonb_array_elements(coalesce(p -> 'payments', '[]')) x;
  select coalesce(sum(net - vat) filter (where kind = 'retail'), 0), coalesce(sum(net) filter (where kind = 'gift_card'), 0)
    into v_product, v_gift_sold from _sale_lines;
  select coalesce(sum(net - vat), 0), coalesce(sum(net), 0) into v_travel_net, v_travel_full
  from _sale_lines where kind = 'travel_fee';
  v_journal := v_journal
    || jsonb_build_array(
         jsonb_build_object('account', 'deposits_held', 'debit', v_deposit),
         -- Paid with a gift card: out of "Gift cards sold". Gift cards sold: into it (not revenue until used).
         jsonb_build_object('account', 'gift_cards', 'debit', v_gift),
         -- Packages sold: into "Prepaid by customers" (not income until used). Sessions used: out of it, into income.
         jsonb_build_object('account', 'prepaid_customers', 'debit', v_used_value),
         jsonb_build_object('account', 'service_revenue',
                            'credit', v_net - v_vat - v_product - v_gift_sold - v_pkg_value - v_travel_net + v_used_value),
         jsonb_build_object('account', 'travel_fees', 'credit', v_travel_net),
         jsonb_build_object('account', 'prepaid_customers', 'credit', v_pkg_value),
         jsonb_build_object('account', 'product_revenue', 'credit', v_product),
         jsonb_build_object('account', 'gift_cards', 'credit', v_gift_sold),
         -- Cash rounding: the few cents over or short, never tax.
         jsonb_build_object('account', 'cash_over_short', 'credit', greatest(v_round, 0)),
         jsonb_build_object('account', 'cash_over_short', 'debit', greatest(-v_round, 0)),
         jsonb_build_object('account', 'vat_payable', 'credit', v_vat - v_tax2),
         jsonb_build_object('account', 'tax2_payable', 'credit', v_tax2),
         jsonb_build_object('account', 'tips_payable', 'credit', v_tip),
         jsonb_build_object('account', 'consumables_used', 'debit', v_cost),
         jsonb_build_object('account', 'inventory', 'credit', v_cost),
         jsonb_build_object('account', 'cost_of_goods_sold', 'debit', v_cogs),
         jsonb_build_object('account', 'inventory', 'credit', v_cogs));
  perform public.post_journal(b.business_id, v_branch, v_today, 'sale', v_sale, 'Sale ' || v_receipt_no, m.id, v_journal);

  if v_deposit_left > 0 then
    -- Deposit larger than the bill: the rest goes back the way it came.
    perform public.post_journal(b.business_id, v_branch, v_today, 'deposit_refund', a.id, 'Deposit above bill', m.id,
      jsonb_build_array(jsonb_build_object('account', 'deposits_held', 'debit', v_deposit_left),
                        jsonb_build_object('account', public.method_account(a.deposit_method), 'credit', v_deposit_left)));
  end if;

  if v_customer.id is not null then
    if exists (select 1 from _sale_lines where kind in ('service', 'package_use', 'membership_use')
                                             or (kind = 'custom' and cat is distinct from 'product')) then
      update customers set visit_count = visit_count + 1, last_visit_at = now() where id = v_customer.id;
    end if;
    update customers set last_purchase_at = now() where id = v_customer.id;
  end if;
  if a.id is not null then
    update appointments set status = 'completed', completed_at = now(), sale_id = v_sale, updated_at = now(),
      started_at = coalesce(started_at, now()),
      deposit_status = case when v_deposit > 0 then 'applied' else deposit_status end
    where id = a.id;
    update home_visits set done_at = coalesce(done_at, now()) where appointment_id = a.id or appointment_id = any (v_group);
    update appointments set status = 'completed', completed_at = now(), sale_id = v_sale, updated_at = now(),
      started_at = coalesce(started_at, now())
    where id = any (v_group) and id <> a.id;
  end if;

  -- Loyalty (Release 3): the reward and points used, then what this sale earns. Stamps: one per counted service paid
  -- for (not free, not a session or visit), noted on its line. A package or a membership paid for earns points only,
  -- no stamps (the owner, 17 Dec: else a package would give a free reward up front). Points: on what was paid, tax
  -- included, without the tip and without gift cards bought (paying with one earns them).
  if v_loyal then
    if v_reward_line is not null then
      insert into loyalty_entries (business_id, branch_id, customer_id, kind, delta, reason, business_date, sale_id, created_by)
      values (b.business_id, v_branch, v_customer.id, 'stamps', -ls.stamps_needed, 'used', v_today, v_sale, m.id);
    end if;
    if v_points_use > 0 then
      insert into loyalty_entries (business_id, branch_id, customer_id, kind, delta, reason, business_date, sale_id, created_by)
      values (b.business_id, v_branch, v_customer.id, 'points', -v_points_use, 'used', v_today, v_sale, m.id);
    end if;
    if ls.stamps_on and public.plan_has(b.business_id, 'loyalty') then
      update sale_lines sl set stamps_earned = floor(sl.qty)::int
      from loyalty_services x
      where sl.sale_id = v_sale and x.service_id = sl.service_id and x.business_id = b.business_id
        and sl.kind = 'service' and sl.net_minor > 0 and sl.benefit is distinct from 'stamp_reward';
      select coalesce(sum(stamps_earned), 0) into v_stamps_earned from sale_lines where sale_id = v_sale;
      if v_stamps_earned > 0 then
        insert into loyalty_entries (business_id, branch_id, customer_id, kind, delta, reason, business_date, expires_on,
                                     sale_id, created_by)
        values (b.business_id, v_branch, v_customer.id, 'stamps', v_stamps_earned, 'earned', v_today,
                (v_today + make_interval(months => ls.stamp_expiry_months))::date, v_sale, m.id);
      end if;
    end if;
    if ls.points_on and public.plan_has(b.business_id, 'loyalty') then
      v_points_earned := floor(greatest(v_net - v_gift_sold - v_travel_full, 0)::numeric * ls.points_earn / ls.points_earn_minor)::int;
      if v_points_earned > 0 then
        insert into loyalty_entries (business_id, branch_id, customer_id, kind, delta, reason, business_date, sale_id,
                                     created_by)
        values (b.business_id, v_branch, v_customer.id, 'points', v_points_earned, 'earned', v_today, v_sale, m.id);
      end if;
    end if;
    select * into v_bal from public.loyalty_balance(v_customer.id, v_today);
  end if;

  -- The receipt's frozen copy, with what is left after this sale (Release 3: "7 sessions left, valid until 31 Mar",
  -- "6 of 10 stamps"). Shared packages say whose they are.
  v_benefits := jsonb_strip_nulls(jsonb_build_object(
    'packages', (select jsonb_agg(jsonb_build_object('id', k.id, 'name', k.name, 'valid_until', k.valid_until,
                   'terms', k.terms,
                   'holder_name', case when k.customer_id <> v_customer.id then h.name end,
                   'left', (select sum(i.sessions - i.used - i.refunded - i.expired) from customer_package_items i
                            where i.customer_package_id = k.id),
                   'items', (select jsonb_agg(jsonb_build_object('id', i.id, 'name', i.name,
                                                                 'left', i.sessions - i.used - i.refunded - i.expired)
                                              order by i.name)
                             from customer_package_items i where i.customer_package_id = k.id))
                 order by k.created_at)
                 from customer_packages k join customers h on h.id = k.customer_id
                 where k.id in (select customer_package_id from _sale_lines where customer_package_id is not null)),
    'memberships', (select jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'benefit', x.benefit,
                      'due_on', x.paid_until, 'visits_left', st.visits_left, 'terms', x.terms,
                      'price_minor', x.monthly_price_minor) order by x.created_at)
                    from customer_memberships x, lateral public.membership_state(x.id, v_today) st
                    where x.id in (select customer_membership_id from _sale_lines where customer_membership_id is not null)),
    'stamps', case when v_loyal and ls.stamps_on then jsonb_build_object('have', v_bal.stamps, 'needed', ls.stamps_needed,
                     'earned', v_stamps_earned, 'used', case when v_reward_line is not null then ls.stamps_needed else 0 end) end,
    'points', case when v_loyal and ls.points_on then jsonb_build_object('have', v_bal.points, 'earned', v_points_earned,
                     'used', v_points_use, 'used_minor', v_points_minor, 'reward_points', ls.points_reward_points,
                     'reward_minor', ls.points_reward_minor, 'min', ls.points_min) end));
  if v_customer.id is not null and public.customer_has_prepaid(v_customer.id, v_today) then
    insert into customer_cards (business_id, customer_id, created_by) values (b.business_id, v_customer.id, m.id)
    on conflict (customer_id) where replaced_at is null do nothing;
  end if;
  if v_gift > 0 then
    v_snapshot := v_snapshot || jsonb_build_object('gift_card_left', v_card.balance_minor - v_gift);
  end if;
  if v_gift_sold > 0 then
    v_snapshot := v_snapshot || jsonb_build_object('gift_cards_sold',
      (select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('code', g.code, 'amount_minor', g.initial_minor,
                                                             'expires_on', g.expires_on)) order by sl.idx)
       from _sale_lines sl join gift_cards g on g.id = sl.gift_card_id where sl.kind = 'gift_card'));
    -- The app also gets each card's private link; it is not kept with the receipt.
    select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('code', g.code, 'amount_minor', g.initial_minor,
                                                          'expires_on', g.expires_on, 'token', g.token)) order by sl.idx)
      into v_cards
    from _sale_lines sl join gift_cards g on g.id = sl.gift_card_id where sl.kind = 'gift_card';
  end if;
  update sales set tax_snapshot = v_snapshot
    || case when v_benefits = '{}'::jsonb then '{}'::jsonb else jsonb_build_object('benefits', v_benefits) end
  where id = v_sale;

  perform public.write_audit(b.business_id, v_branch, m.id, 'create', 'sale', v_sale,
    'Saved sale ' || v_receipt_no || ' · ' || public.fmt_money(v_total, bu.currency));

  return jsonb_build_object('sale_id', v_sale, 'number', v_number, 'receipt_no', v_receipt_no, 'total_minor', v_total,
    'vat_minor', v_vat, 'deposit_applied_minor', v_deposit, 'gift_card_minor', v_gift, 'cash_rounding_minor', v_round,
    'due_minor', v_due + v_round, 'gift_cards', v_cards, 'mode', v_tax ->> 'mode', 'warnings', to_jsonb(v_warnings),
    'benefits', v_benefits, 'repeated', false)
    || case when hv.appointment_id is not null
            then jsonb_build_object('travel_fee_minor', v_travel_full, 'stylist_cash_minor', v_stylist_cash)
            else '{}'::jsonb end;
end;
$function$;
CREATE FUNCTION public.old_report_monthly(p_branch uuid, p_month text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  m members := public.require_report(p_branch);
  b record := public.month_bounds(p_month);
  prev record := public.month_bounds(to_char((p_month || '-01')::date - interval '1 month', 'YYYY-MM'));
  v_result jsonb;
begin
  with totals as (
    select a.type, sum(l.debit_minor - l.credit_minor)::bigint as bal, e.business_date
    from journal_lines l join journal_entries e on e.id = l.entry_id join accounts a on a.id = l.account_id
    where e.business_id = m.business_id and (e.branch_id = p_branch or e.branch_id is null)
      and e.business_date between prev.d_from and b.d_to and a.type in ('income', 'expense')
    group by a.type, e.business_date
  )
  select jsonb_build_object(
    'month', p_month,
    'days', (select jsonb_agg(jsonb_build_object(
        'date', d::date,
        -- Sales never include the tip (owner's app check A7): the tip is the stylist's, shown apart.
        'sales_minor', coalesce((select sum(total_minor - tip_minor - gift_card_minor) from sales where branch_id = p_branch and business_date = d::date), 0),
        'tips_minor', coalesce((select sum(tip_minor) from sales where branch_id = p_branch and business_date = d::date), 0),
        'sales', (select count(*) from sales where branch_id = p_branch and business_date = d::date
                   and not public.sale_only_used(sales.id)),
        'services', coalesce((select sum(sl.qty) from sale_lines sl join sales s on s.id = sl.sale_id
                              where s.branch_id = p_branch and s.business_date = d::date and public.is_service_done(sl.kind, sl.employee_id, sl.returned_on)), 0),
        'refunds_minor', coalesce((select sum(amount_minor) from refunds where branch_id = p_branch and business_date = d::date), 0),
        'expenses_minor', coalesce((select sum(amount_minor) from expenses where branch_id = p_branch
                                    and business_date = d::date and status = 'posted'), 0)) order by d)
      from generate_series(b.d_from, b.d_to, interval '1 day') d),
    'revenue_minor', coalesce((select -sum(bal) from totals where type = 'income' and business_date >= b.d_from), 0),
    'costs_minor', coalesce((select sum(bal) from totals where type = 'expense' and business_date >= b.d_from), 0),
    'prev_revenue_minor', coalesce((select -sum(bal) from totals where type = 'income' and business_date <= prev.d_to), 0),
    'prev_costs_minor', coalesce((select sum(bal) from totals where type = 'expense' and business_date <= prev.d_to), 0)
  ) into v_result;
  -- A manager sees sales, not the books: no revenue, costs or result.
  if m.role = 'manager' then
    v_result := v_result || '{"revenue_minor": null, "costs_minor": null, "prev_revenue_minor": null, "prev_costs_minor": null}';
  end if;
  return v_result;
end;
$function$;
CREATE FUNCTION public.old_payroll_changes(p_run uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  r payroll_runs;
  v_changes int;
  v_missed jsonb;
begin
  select * into r from payroll_runs where id = p_run;
  if r.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if not public.has_role(r.business_id, array['owner', 'accountant']::member_role[]) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  -- What came in after the work-out: the month's sales and refunds, its pay changes and its leave.
  v_changes := (select count(*) from sales s where s.business_id = r.business_id and s.created_at > r.generated_at
                  and to_char(s.business_date, 'YYYY-MM') = r.period)
             + (select count(*) from refunds f where f.business_id = r.business_id and f.created_at > r.generated_at
                  and to_char(f.business_date, 'YYYY-MM') = r.period)
             + (select count(*) from payroll_adjustments a where a.business_id = r.business_id
                  and a.created_at > r.generated_at and a.period <= r.period)
             + (select count(*) from leaves l where l.business_id = r.business_id and l.updated_at > r.generated_at
                  and l.status in ('approved', 'cancelled') and l.decided_at is not null
                  and to_char(l.start_date, 'YYYY-MM') <= r.period and to_char(l.end_date, 'YYYY-MM') >= r.period);
  -- An approved month: the commission on its sales saved after the work-out, by person.
  select coalesce(jsonb_agg(jsonb_build_object('employee_id', x.employee_id, 'full_name', x.full_name,
                                               'commission_minor', x.missed) order by x.full_name), '[]')
    into v_missed
  from (select e.id as employee_id, e.full_name, sum(sl.commission_minor)::bigint as missed
        from sale_line_people sl join sales s on s.id = sl.sale_id join employees e on e.id = sl.employee_id
        where r.status <> 'generated' and s.business_id = r.business_id and s.created_at > r.generated_at
          and to_char(s.business_date, 'YYYY-MM') = r.period
        group by e.id, e.full_name having sum(sl.commission_minor) > 0) x;
  return jsonb_build_object(
    'generated_at', r.generated_at,
    'stale', r.status = 'generated' and public.payroll_stale(r.id),
    'changes', v_changes,
    'missed', v_missed,
    'missed_minor', (select coalesce(sum((m ->> 'commission_minor')::bigint), 0) from jsonb_array_elements(v_missed) m));
end;
$function$;
CREATE FUNCTION public.old_submit_cash_count(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_branch uuid := (p ->> 'branch_id')::uuid;
  m members := public.require_can(v_branch, 'countCash');
  v_today date := public.branch_today(v_branch);
  v_date date := coalesce(nullif(p ->> 'business_date', '')::date, v_today);
  v_approve boolean := coalesce((p ->> 'approve')::boolean, false);
  v_submit boolean := coalesce((p ->> 'submit')::boolean, false) or v_approve;
  v_counted bigint := nullif(p ->> 'counted_cash_minor', '')::bigint;
  v_taken bigint := coalesce(nullif(p ->> 'taken_out_minor', '')::bigint, 0);
  v_to text := nullif(p ->> 'taken_out_to', '');
  v_reason text := nullif(btrim(p ->> 'reason'), '');
  v_confirmed boolean := coalesce((p ->> 'drawer_closed_confirmed')::boolean, false);
  v_expected bigint;
  v_reason_limit bigint := (public.branch_control(v_branch, 'cash_reason_minor'))::bigint;
  c cash_closings;
begin
  if v_approve and m.role <> 'owner' then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if v_date > v_today then
    raise exception 'invalid_date' using errcode = '22023';
  end if;
  -- Cash taken out of the drawer at the close: owner and manager.
  if v_taken > 0 and public.role_level(m.role, 'cashOut') is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if (v_counted is not null and v_counted < 0) or v_taken < 0 or (v_to is not null and v_to not in ('bank', 'owner')) then
    raise exception 'invalid_amount' using errcode = '22023';
  end if;
  -- One close at a time per branch (two phones submitting together).
  perform pg_advisory_xact_lock(hashtext('close:' || v_branch::text));
  select * into c from cash_closings where branch_id = v_branch and business_date = v_date for update;
  if c.status in ('pending_approval', 'approved') then
    raise exception 'day_closed' using errcode = '22023';
  end if;

  if v_submit then
    -- Days close in order: once a later day is closed, this one can no longer change its books; and an
    -- earlier close waiting for approval would still move this day's opening cash when approved.
    if exists (select 1 from cash_closings where branch_id = v_branch and business_date > v_date and status <> 'draft') then
      raise exception 'invalid_date' using errcode = '22023';
    end if;
    if exists (select 1 from cash_closings where branch_id = v_branch and business_date < v_date
               and status = 'pending_approval') then
      raise exception 'previous_close_pending' using errcode = '22023';
    end if;
    v_expected := public.drawer_cash_on(v_branch, v_date);
    if v_counted is null then
      raise exception 'count_required' using errcode = '22023';
    end if;
    if not v_confirmed then
      raise exception 'confirm_required' using errcode = '22023';
    end if;
    if v_counted <> v_expected and abs(v_counted - v_expected) >= v_reason_limit
       and length(coalesce(v_reason, '')) < 3 then
      raise exception 'reason_required' using errcode = '22023';
    end if;
    if v_taken > v_counted or (v_taken > 0 and v_to is null) then
      raise exception 'invalid_amount' using errcode = '22023';
    end if;
  end if;

  if c.id is null then
    insert into cash_closings (business_id, branch_id, business_date, created_by)
    values (m.business_id, v_branch, v_date, m.id) returning * into c;
  end if;
  update cash_closings set
    counted_cash_minor = v_counted,
    denominations = coalesce(p -> 'denominations', '{}'),
    counted_by = m.id,
    drawer_closed_confirmed = v_confirmed,
    reason = v_reason,
    taken_out_minor = v_taken,
    taken_out_to = case when v_taken > 0 then v_to end,
    status = case when v_submit then 'pending_approval' else 'draft' end,
    opening_cash_minor = case when v_submit then public.drawer_cash_on(v_branch, v_date - 1) end,
    expected_cash_minor = case when v_submit then v_expected end,
    variance_minor = case when v_submit then v_counted - v_expected end,
    submitted_by = case when v_submit then m.id end,
    submitted_at = case when v_submit then now() end,
    updated_at = now()
  where id = c.id
  returning * into c;

  if v_submit then
    perform public.write_audit(m.business_id, v_branch, m.id, 'submit', 'cash_closing', c.id,
      'Submitted cash close ' || to_char(v_date, 'DD Mon') || ': counted ' || public.fmt_money(v_counted)
      || ', expected ' || public.fmt_money(v_expected) || ', difference ' || public.fmt_money(v_counted - v_expected));
    if v_approve then
      return public.old_approve_cash_closing(c.id);
    end if;
  end if;
  return to_jsonb(c);
end;
$function$;
CREATE FUNCTION public.old_approve_cash_closing(p_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  c cash_closings;
  m members;
  v_lines jsonb := '[]';
begin
  select * into c from cash_closings where id = p_id for update;
  if c.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  m := public.require_can(c.branch_id, 'approveClosing');
  -- Separate duties: a manager does not approve a count they made or sent in (the owner may).
  if m.role <> 'owner' and (c.counted_by = m.id or c.submitted_by = m.id) then
    raise exception 'own_count' using errcode = '42501';
  end if;
  if c.status <> 'pending_approval' then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  if c.variance_minor < 0 then          -- short: the missing cash becomes a cost
    v_lines := v_lines || jsonb_build_array(jsonb_build_object('account', 'cash_over_short', 'debit', -c.variance_minor),
                                            jsonb_build_object('account', 'cash', 'credit', -c.variance_minor));
  elsif c.variance_minor > 0 then       -- over: the extra cash reduces that cost
    v_lines := v_lines || jsonb_build_array(jsonb_build_object('account', 'cash', 'debit', c.variance_minor),
                                            jsonb_build_object('account', 'cash_over_short', 'credit', c.variance_minor));
  end if;
  if c.taken_out_minor > 0 then
    v_lines := v_lines || jsonb_build_array(
      jsonb_build_object('account', case c.taken_out_to when 'owner' then 'owner_drawings' else 'bank' end,
                         'debit', c.taken_out_minor),
      jsonb_build_object('account', 'cash', 'credit', c.taken_out_minor));
  end if;
  perform public.post_journal(c.business_id, c.branch_id, c.business_date, 'cash_close', c.id,
    'Cash close ' || c.business_date, m.id, v_lines);
  update cash_closings set status = 'approved', approved_by = m.id, approved_at = now(), updated_at = now()
  where id = p_id returning * into c;
  perform public.write_audit(c.business_id, c.branch_id, m.id, 'approve', 'cash_closing', c.id,
    'Approved cash close ' || to_char(c.business_date, 'DD Mon') || ' · difference ' || public.fmt_money(c.variance_minor));
  return to_jsonb(c);
end;
$function$;
CREATE FUNCTION public.old_dashboard_today(p_branch uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  m members := public.require_member(p_branch, array['owner', 'manager', 'cashier', 'staff', 'accountant']::member_role[]);
  b branches;
  v_today date := public.branch_today(p_branch);
  v_front boolean := m.role in ('owner', 'manager', 'cashier', 'accountant');
  v_me uuid;
  out jsonb := '{}';
begin
  select * into b from branches where id = p_branch;
  out := jsonb_build_object('business_date', v_today, 'role', m.role);

  if v_front then
    out := out || jsonb_build_object(
      -- Money out today: expenses (not reversed) and supplier payments (tables from migration …011).
      'money_out', jsonb_build_object(
          'expenses_minor', coalesce((select sum(amount_minor) from expenses
                                      where branch_id = p_branch and business_date = v_today and status = 'posted'), 0),
          'supplier_payments_minor', coalesce((select sum(amount_minor) from supplier_payments
                                               where branch_id = p_branch and business_date = v_today), 0)),
      -- Cash closing (tables from migration …012): today's status, closes waiting for the owner, and
      -- earlier days in the last week that had cash but were never submitted.
      'closing', jsonb_build_object(
          'today_status', coalesce((select status from cash_closings
                                    where branch_id = p_branch and business_date = v_today), 'open'),
          'pending_approval', (select count(*) from cash_closings
                               where branch_id = p_branch and status = 'pending_approval'),
          'pending', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'business_date', c.business_date,
                                 'variance_minor', c.variance_minor) order by c.business_date)
                               from cash_closings c where c.branch_id = p_branch and c.status = 'pending_approval'), '[]'),
          'unclosed_days', coalesce((select jsonb_agg(d.day order by d.day) from (
                               select distinct e.business_date as day from journal_entries e
                               join journal_lines l on l.entry_id = e.id and l.account_id = public.acct(b.business_id, 'cash')
                               where e.branch_id = p_branch and e.business_date between v_today - 7 and v_today - 1
                                 -- a day before the latest close can no longer be closed on its own
                                 and e.business_date > coalesce((select max(c.business_date) from cash_closings c
                                                                 where c.branch_id = p_branch and c.status <> 'draft'),
                                                                v_today - 8)) d
                               where not public.no_closing_needed(p_branch, d.day)), '[]'),
          -- The day of the last approved count: approving resets the expected cash to the counted cash. Null: none.
          'last_count', (select max(c.business_date) from cash_closings c
                         where c.branch_id = p_branch and c.status = 'approved'),
          -- Whether the expected cash carries a day before today that no approved count has reset.
          'earlier_cash', exists (select 1 from journal_entries e
                                  join journal_lines l on l.entry_id = e.id and l.account_id = public.acct(b.business_id, 'cash')
                                  where e.branch_id = p_branch and e.business_date < v_today
                                    and e.business_date > coalesce((select max(c.business_date) from cash_closings c
                                                                    where c.branch_id = p_branch and c.status = 'approved'),
                                                                   '-infinity'::date)),
          -- Days older than the last week that had cash and were never closed (A-to-Z answers, 14 Dec 2026): how
          -- many, and the oldest, so an open day cannot stay hidden. The last week's (1 to 7 days back) are in
          -- unclosed_days, by the same rule.
          'unclosed_older', (select jsonb_build_object('count', count(*), 'oldest', min(d.day)) from (
                               select distinct e.business_date as day from journal_entries e
                               join journal_lines l on l.entry_id = e.id and l.account_id = public.acct(b.business_id, 'cash')
                               where e.branch_id = p_branch and e.business_date < v_today - 7
                                 and e.business_date > coalesce((select max(c.business_date) from cash_closings c
                                                                 where c.branch_id = p_branch and c.status <> 'draft'),
                                                                '-infinity'::date)) d
                               where not public.no_closing_needed(p_branch, d.day))),
      -- Stock, counted as Inventory counts it (owner's fix list, 16 Nov): low is above zero and at or below the
      -- reorder level; out of stock is zero or below; below zero needs a stock count. Tools that need a service
      -- within a week.
      'stock', (select jsonb_build_object(
          'low', count(*) filter (where x.state = 'low'),
          -- Same stock left: by name since file 245, so the two can be compared.
          'low_items', coalesce(jsonb_agg(x.name order by x.qty, x.name) filter (where x.state = 'low'), '[]'),
          'out', count(*) filter (where x.state = 'out'),
          'out_items', coalesce(jsonb_agg(x.name order by x.qty, x.name) filter (where x.state = 'out'), '[]'),
          'count_needed', count(*) filter (where x.state = 'out' and x.qty < 0),
          'tools_due', count(*) filter (where x.kind = 'tool' and (x.condition = 'needs_service'
                                          or x.next_service_date <= v_today + 7)))
        from (select i.name, i.kind, i.condition, i.next_service_date, coalesce(sl.qty, 0) as qty,
                     public.stock_state(i.kind, i.active, coalesce(sl.qty, 0), i.reorder_level) as state
              from inventory_items i
              left join stock_levels sl on sl.item_id = i.id and sl.branch_id = p_branch
              where i.business_id = b.business_id and i.active) x),
      -- Blind count: hidden from the front desk until today's count is in (null = hidden).
      'expected_cash', case when public.cash_visible(p_branch, v_today, m.role)
                            then public.drawer_cash_on(p_branch, v_today) end,
      'expected_cash_yesterday', case when public.cash_visible(p_branch, v_today - 1, m.role)
                                      then public.drawer_cash_on(p_branch, v_today - 1) end,
      'sales', (select jsonb_build_object(
          'count', count(*) filter (where not public.sale_only_used(sales.id)),
          -- Sales never include the tip (owner's app check A7); the day's tips are given apart.
          'total_minor', coalesce(sum(total_minor - tip_minor - gift_card_minor), 0),
          'tips_minor', coalesce(sum(tip_minor), 0),
          'refunded_minor', coalesce((select sum(amount_minor) from refunds r
                                      where r.branch_id = p_branch and r.business_date = v_today), 0),
          'services', coalesce((select sum(sl.qty) from sale_lines sl join sales s2 on s2.id = sl.sale_id
                                where s2.branch_id = p_branch and s2.business_date = v_today and public.is_service_done(sl.kind, sl.employee_id, sl.returned_on)), 0))
        from sales where branch_id = p_branch and business_date = v_today),
      'payment_mix', (select jsonb_build_object(
          'cash', coalesce(sum(sp.amount_minor) filter (where sp.method = 'cash'), 0),
          'card', coalesce(sum(sp.amount_minor) filter (where sp.method = 'card'), 0),
          'wallet', coalesce(sum(sp.amount_minor) filter (where sp.method = 'wallet'), 0),
          'deposits', coalesce((select sum(deposit_applied_minor) from sales
                                where branch_id = p_branch and business_date = v_today), 0))
        from sale_payments sp join sales s on s.id = sp.sale_id
        where s.branch_id = p_branch and s.business_date = v_today),
      -- The week's revenue: not for the front desk, whose Home is today only (owner's fix list, 16 Nov).
      'revenue_7d', case when m.role <> 'cashier' then (select jsonb_agg(jsonb_build_object('date', d::date, 'total_minor', coalesce(
            (select sum(total_minor - tip_minor - gift_card_minor) from sales where branch_id = p_branch and business_date = d::date), 0))
            order by d)
        from generate_series(v_today - 6, v_today, interval '1 day') d) end,
      'top_services', coalesce((select jsonb_agg(t order by t.revenue_minor desc) from (
          select sl.name_snapshot as name, sum(sl.qty) as count, sum(sl.net_minor) as revenue_minor
          from sale_lines sl join sales s on s.id = sl.sale_id
          where s.branch_id = p_branch and s.business_date > v_today - 7 and sl.kind = 'service'
          group by sl.name_snapshot order by sum(sl.net_minor) desc limit 5) t), '[]'),
      'staff_today', coalesce((select jsonb_agg(jsonb_build_object(
            'employee_id', e.id, 'name', e.full_name, 'colour', e.colour,
            'services', coalesce(x.services, 0), 'sales_minor', coalesce(x.sales_minor, 0),
            'commission_minor', case when m.role in ('cashier', 'manager') then null else coalesce(x.commission_minor, 0) end,
            'busy', exists (select 1 from appointments ap where e.id = case when ap.bath_min is null or ap.groom_started_at is not null then ap.employee_id
                                                          when ap.bath_ended_at is null then ap.bather_id end and ap.status = 'in_progress'
                            and ap.business_date = v_today and ap.branch_id = p_branch),
            -- Today from the roster and the clock (owner's app check A5): on shift, on a break, done, day off, not in
            -- yet, late and not in, absent; "available" only for someone with no roster at all who has not clocked in.
            'status', case when ad.status = 'not_in' and not exists (select 1 from rosters r where r.employee_id = e.id)
                           then 'available' else coalesce(ad.status, 'available') end,
            'late_minutes', case when ad.late then ad.late_minutes end,
            'shift_start', ad.shift_start, 'shift_end', ad.shift_end)
            order by coalesce(x.sales_minor, 0) desc, e.full_name)
          from employees e
          left join (select * from public.attendance_day(p_branch)) ad on ad.employee_id = e.id
          left join lateral (
            select sum(sl.qty) filter (where public.is_service_done(sl.kind, sl.employee_id, sl.returned_on)) as services, sum(sl.net_minor) as sales_minor,
                   sum(sl.commission_minor) as commission_minor
            from sale_line_people sl join sales s on s.id = sl.sale_id
            where sl.employee_id = e.id and s.business_date = v_today and s.branch_id = p_branch) x on true
          where e.branch_id = p_branch and e.active and public.takes_clients(e.role_title)), '[]'),
      -- Supplier bills due within a week or overdue (owner and accountant; cashiers see no balances).
      'bills', case when m.role in ('owner', 'accountant') then (select jsonb_build_object(
          'overdue_count', count(*) filter (where due_date < v_today),
          'overdue_minor', coalesce(sum(total_minor - paid_minor) filter (where due_date < v_today), 0),
          'due_soon_count', count(*) filter (where due_date between v_today and v_today + 7),
          'due_soon_minor', coalesce(sum(total_minor - paid_minor) filter (where due_date between v_today and v_today + 7), 0))
        from purchase_bills where business_id = b.business_id and status in ('unpaid', 'partial')) end,
      -- Payroll (…016): a month waiting for approval, and paid WPS payslips still without the transfer proof.
      'payroll', case when m.role in ('owner', 'accountant') then jsonb_build_object(
          'pending_period', (select period from payroll_runs where business_id = b.business_id and status = 'generated'
                             order by period desc limit 1),
          'wps_missing', (select count(*) from payroll_lines l join payroll_runs r on r.id = l.run_id
                          where r.business_id = b.business_id and l.wps_status = 'required' and l.paid_at is not null)) end,
      -- Compliance (…017): readiness and records needing attention (owner and manager, who look after the records,
      -- as the control summary gives them); today's hygiene log (owner, manager, cashier).
      'compliance', case when m.role in ('owner', 'manager') then (select jsonb_build_object(
          'readiness', public.compliance_readiness(b.business_id),
          'attention', count(*) filter (where status <> 'valid'),
          -- One count per real status (owner's app check A4): "expired" only once the date has passed, and the days
          -- to the nearest expiry inside its reminder window.
          'expired', count(*) filter (where status = 'expired'),
          'missing', count(*) filter (where status = 'missing'),
          'missing_date', count(*) filter (where status = 'missing_date'),
          'evidence_missing', count(*) filter (where status = 'evidence_missing'),
          'due_soon', count(*) filter (where status = 'due_soon'),
          'soonest_days', min(days_left) filter (where status in ('due_soon', 'evidence_missing')
                                                   and days_left between 0 and reminder_days))
        from public.compliance_status(b.business_id)) end,
      -- Shifts on earlier days with no clock-out (owner's app check D1), for those who fix them (owner, manager).
      'missed_clock_outs', case when public.role_level(m.role, 'fixAttendance') is not null then
          (select count(*) from attendance a where a.branch_id = p_branch and a.business_date < v_today
             and (a.clock_out is null or a.no_clock_out)) end,
      'hygiene_signed', case when m.role in ('owner', 'manager', 'cashier')
          then exists (select 1 from hygiene_logs where branch_id = p_branch and business_date = v_today) end,
      -- History is for the owner (and the read-only accountant), not the front desk.
      'activity', case when m.role in ('owner', 'accountant') then coalesce((select jsonb_agg(jsonb_build_object(
            'summary', al.summary, 'at', al.created_at, 'actor', mem.display_name) order by al.created_at desc)
          from (select * from audit_log
                where business_id = b.business_id and (branch_id = p_branch or branch_id is null)
                order by created_at desc limit 6) al
          left join members mem on mem.id = al.actor_member_id), '[]') end
    );
  end if;

  if m.role in ('owner', 'manager', 'cashier', 'staff') then
    out := out || jsonb_build_object('appointments', (select jsonb_build_object(
        'completed', count(*) filter (where status = 'completed'),
        'waiting', count(*) filter (where status = 'waiting'),
        'in_progress', count(*) filter (where status = 'in_progress'),
        'booked', count(*) filter (where status = 'booked'),
        'no_show', count(*) filter (where status = 'no_show'))
      from appointments where branch_id = p_branch and business_date = v_today));
  end if;

  if m.role = 'owner' then
    out := out || jsonb_build_object('setup', jsonb_build_object(
      'services', exists (select 1 from services where business_id = b.business_id and status = 'active'),
      'staff', exists (select 1 from members where business_id = b.business_id and role <> 'owner'),
      'tax', coalesce((b.settings ->> 'tax_confirmed')::boolean, false),
      'opening_cash', coalesce((b.settings ->> 'opening_cash_set')::boolean, false),
      -- M2 steps (01-PRODUCT §3.1): opening stock counted, suppliers added.
      'opening_stock', coalesce((b.settings ->> 'opening_stock_set')::boolean, false),
      'suppliers', exists (select 1 from suppliers where business_id = b.business_id),
      -- Release 2 Part B: the branch's Google review link added.
      'google_review', b.google_review_url is not null));
  end if;

  if m.role = 'staff' then
    select id into v_me from employees where member_id = m.id;
    out := out || jsonb_build_object('me', jsonb_build_object(
      'services_today', coalesce((select sum(sl.qty) from sale_line_people sl join sales s on s.id = sl.sale_id
         where sl.employee_id = v_me and s.business_id = m.business_id and s.business_date = v_today
           and public.is_service_done(sl.kind, sl.employee_id, sl.returned_on)), 0),
      'sales_today_minor', coalesce((select sum(sl.net_minor) from sale_line_people sl join sales s on s.id = sl.sale_id
         where sl.employee_id = v_me and s.business_id = m.business_id and s.business_date = v_today), 0),
      -- The same figure payroll uses (after refunds, never on the tip).
      'commission_month_minor', public.commission_for(v_me, to_char(v_today, 'YYYY-MM')),
      -- Their tips today (brief B8), less any tip refunded today, as the staff report counts them.
      'tips_today_minor', coalesce((select sum(s.tip_minor) from sale_tip_people s
         where s.tip_employee_id = v_me and s.branch_id = p_branch and s.business_date = v_today), 0)
        - coalesce((select sum(r.tip_minor) from refund_tip_people r
         where r.tip_employee_id = v_me and r.branch_id = p_branch and r.business_date = v_today), 0)));
  end if;

  return out;
end;
$function$;
CREATE FUNCTION public.old_owner_control(p_branch uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  m members := public.require_member(p_branch, array['owner', 'manager', 'accountant']::member_role[]);
  c cash_closings;
  v_today date := public.branch_today(p_branch);
  v_cash uuid := public.acct(m.business_id, 'cash');
begin
  select * into c from cash_closings where branch_id = p_branch and status <> 'draft' order by business_date desc limit 1;
  return jsonb_build_object(
    'last_close_date', c.business_date,
    'last_close_variance_minor', c.variance_minor,
    'unclosed_days', coalesce((
      select jsonb_agg(d.day order by d.day desc)
      from (select distinct e.business_date as day from journal_entries e
            join journal_lines l on l.entry_id = e.id and l.account_id = v_cash
            where e.branch_id = p_branch and e.business_date > v_today - 30 and e.business_date < v_today) d
      where not public.no_closing_needed(p_branch, d.day) and not exists (select 1 from cash_closings cc where cc.branch_id = p_branch and cc.business_date = d.day
                          and cc.status in ('pending_approval', 'approved'))), '[]'::jsonb),
    'supplier_owed_minor', coalesce((select sum(total_minor - paid_minor) from purchase_bills
                                     where business_id = m.business_id and status in ('unpaid', 'partial')), 0),
    -- Low or out of stock, as Inventory counts them (owner's fix list, 16 Nov).
    'low_items', (select count(*) from inventory_items i left join stock_levels s on s.item_id = i.id and s.branch_id = p_branch
                  where i.business_id = m.business_id
                    and public.stock_state(i.kind, i.active, coalesce(s.qty, 0), i.reorder_level) is not null),
    'compliance_issues', case when m.role in ('owner', 'manager')
      then (select count(*) from public.compliance_status(m.business_id) where status <> 'valid') end);
end;
$function$;
CREATE FUNCTION public.old_closing_preview(p_branch uuid, p_date date DEFAULT NULL::date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  m members := public.require_can(p_branch, 'viewClosing');
  v_today date := public.branch_today(p_branch);
  v_date date := coalesce(p_date, v_today);
  v_cash uuid := public.acct(m.business_id, 'cash');
  c cash_closings;
  v_show boolean;
begin
  select * into c from cash_closings where branch_id = p_branch and business_date = v_date;
  v_show := public.cash_visible(p_branch, v_date, m.role);
  return jsonb_build_object(
    'business_date', v_date,
    'is_today', v_date = v_today,
    'closed_day', coalesce((public.special_on(p_branch, v_date)).kind = 'closed', false),
    -- Blind count: nothing that adds up to the expected cash until the count is in.
    'blind', not v_show,
    'opening_cash_minor', case when v_show then coalesce(c.opening_cash_minor, public.drawer_cash_on(p_branch, v_date - 1)) end,
    'expected_cash_minor', case when v_show then coalesce(c.expected_cash_minor, public.drawer_cash_on(p_branch, v_date)) end,
    'lines', case when not v_show then '[]'::jsonb else coalesce((select jsonb_agg(jsonb_build_object('kind', x.kind, 'entries', x.n, 'amount_minor', x.amount)
                                        order by x.amount desc)
       from (select e.source_type as kind, count(distinct e.id)::int as n, sum(l.debit_minor - l.credit_minor)::bigint as amount
             from journal_lines l join journal_entries e on e.id = l.entry_id
             where e.branch_id = p_branch and e.business_date = v_date and l.account_id = v_cash
               and e.source_type <> 'cash_close'
             group by e.source_type) x), '[]') end,
    'tips_owed', coalesce((select jsonb_agg(to_jsonb(t)) from public.tips_owed(p_branch) t where t.owed_minor > 0), '[]'),
    'closing', case when c.id is null then null else to_jsonb(c) end)
    -- Release 4: "With <name>", only when a stylist holds cash.
    || coalesce(public.cash_with_stylists(p_branch, v_date), '{}'::jsonb);
end;
$function$;
CREATE FUNCTION public.old_closing_history(p_branch uuid, p_days integer DEFAULT 30)
 RETURNS TABLE(business_date date, status text, closing_id uuid, expected_cash_minor bigint, counted_cash_minor bigint, variance_minor bigint, reason text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  m members := public.require_can(p_branch, 'viewClosing');
  v_today date := public.branch_today(p_branch);
  v_cash uuid := public.acct(m.business_id, 'cash');
begin
  return query
    select d.day, coalesce(c.status, 'open'), c.id,
           coalesce(c.expected_cash_minor,
                    case when public.cash_visible(p_branch, d.day, m.role) then public.drawer_cash_on(p_branch, d.day) end),
           c.counted_cash_minor, c.variance_minor, c.reason
    from (select distinct e.business_date as day from journal_entries e
          join journal_lines l on l.entry_id = e.id and l.account_id = v_cash
          where e.branch_id = p_branch and e.business_date > v_today - greatest(p_days, 1)
          union
          select cc.business_date from cash_closings cc
          where cc.branch_id = p_branch and cc.business_date > v_today - greatest(p_days, 1)) d
    left join cash_closings c on c.branch_id = p_branch and c.business_date = d.day
    order by d.day desc;
end;
$function$;
CREATE FUNCTION public.old_report_closing(p_branch uuid, p_month text)
 RETURNS TABLE(business_date date, status text, expected_minor bigint, counted_minor bigint, variance_minor bigint, taken_out_minor bigint, reason text, counted_by text, approved_by text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  m members := public.require_report(p_branch);
  b record := public.month_bounds(p_month);
begin
  return query
    select d::date, coalesce(c.status, 'open'),
           coalesce(c.expected_cash_minor, case when public.cash_visible(p_branch, d::date, m.role)
                                                then public.drawer_cash_on(p_branch, d::date) end),
           c.counted_cash_minor, c.variance_minor, coalesce(c.taken_out_minor, 0), c.reason,
           (select display_name from members where id = c.counted_by),
           (select display_name from members where id = c.approved_by)
    from generate_series(b.d_from, least(b.d_to, public.branch_today(p_branch)), interval '1 day') d
    left join cash_closings c on c.branch_id = p_branch and c.business_date = d::date
    order by d;
end;
$function$;
CREATE FUNCTION public.old_public_booking_page(p_slug text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  b branches := public.booking_branch(p_slug);
  bu businesses;
  v_home boolean;
begin
  if b.id is null then
    return null;
  end if;
  v_home := public.home_on(b.id);
  select * into bu from businesses where id = b.business_id;
  return jsonb_build_object(
    'salon', jsonb_build_object(
      'business_name', bu.name, 'branch_name', b.name, 'mode', b.mode, 'address', b.address, 'phone', b.phone,
      'logo_path', b.logo_path, 'cover_path', b.cover_path, 'instagram', b.instagram,
      'open_days', b.opening_hours -> 'days', 'currency', bu.currency, 'timezone', public.branch_tz(b.id),
      'country_code', bu.country_code, 'today', public.branch_today(b.id),
      'open_dates', public.open_dates(b.id), 'notices', public.hours_ahead(b.id, 14),
      'cancel_cutoff_hours', coalesce((b.settings ->> 'cancel_cutoff_hours')::int, 12),
      'tax_added', b.vat_mode = 'on' and not b.tax_inclusive and b.tax_rate_bps > 0, 'tax_name', b.tax_name),
    'categories', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'translations', c.translations)
                                             order by c.sort, c.name)
                            from service_categories c where c.business_id = b.business_id and not c.archived
                              and exists (select 1 from services s where s.category_id = c.id and s.status = 'active'
                                            and s.for_pets = (b.mode::text = 'pets')
                                            and (v_home or s.place <> 'home'))), '[]'),
    'services', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'category_id', s.category_id, 'name', s.name,
                                             'translations', s.translations, 'price_minor', s.price_minor,
                                             'duration_min', s.duration_min)
                                             || case when s.for_pets then public.pet_prices_json(s.id) else '{}'::jsonb end
                                             || case when v_home then jsonb_build_object('place', s.place,
                                               'home_price_minor', coalesce(s.home_price_minor, s.price_minor),
                                               'home_duration_min', coalesce(s.home_duration_min, s.duration_min))
                                                else '{}'::jsonb end order by s.name)
                          from services s where s.business_id = b.business_id and s.status = 'active'
                            and s.for_pets = (b.mode::text = 'pets')
                            and (v_home or s.place <> 'home')), '[]'),
    'staff', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'name', public.public_staff_name(e.full_name))
                                        order by e.full_name)
                       from employees e where e.branch_id = b.id and e.active and public.takes_clients(e.role_title)), '[]'))
    || case when b.mode::text = 'pets' then jsonb_build_object('pets', public.pet_page_json(b.business_id)) else '{}'::jsonb end
    || case when v_home then jsonb_build_object('home', jsonb_build_object('lat', b.lat, 'lng', b.lng,
         'areas', coalesce((select jsonb_agg(jsonb_build_object('name', x.name, 'shape', x.shape, 'radius_m', x.radius_m,
                              'points', x.points, 'fee_kind', x.fee_kind, 'fee_minor', x.fee_minor,
                              'min_order_minor', x.min_order_minor) order by x.created_at, x.id)
                            from service_areas x where x.branch_id = b.id and x.active), '[]'))) else '{}'::jsonb end;
end;
$function$;
CREATE FUNCTION public.old_public_booking(p_token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  a appointments;
  b branches;
  bu businesses;
  v_cutoff int;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{24}$' then
    raise exception 'invalid_token' using errcode = '22023';
  end if;
  select * into a from appointments where booking_token = p_token;
  if a.id is null then
    return null;
  end if;
  select * into b from branches where id = a.branch_id;
  select * into bu from businesses where id = a.business_id;
  v_cutoff := coalesce((b.settings ->> 'cancel_cutoff_hours')::int, 12);
  return jsonb_build_object(
    'status', a.status, 'scheduled_at', a.scheduled_at, 'duration_min', a.duration_min, 'customer_name', a.customer_name,
    'staff_name', (select public.public_staff_name(e.full_name) from employees e where e.id = a.employee_id),
    'services', coalesce((select jsonb_agg(jsonb_build_object('name', x.name_snapshot, 'price_minor', x.price_minor))
                          from appointment_services x where x.appointment_id = a.id), '[]'),
    'can_cancel', a.status = 'booked' and (now() <= a.scheduled_at - make_interval(hours => v_cutoff) or public.salon_changed_hours(a)),
    'can_change', public.customer_may_change(a),
    -- Release 3: what the customer has left (packages, memberships, stamps and points), only on this private link.
    'balances', public.public_balances(a.customer_id, a.branch_id),
    'salon', jsonb_build_object(
      'business_name', bu.name, 'branch_name', b.name, 'mode', b.mode, 'address', b.address, 'phone', b.phone,
      'logo_path', b.logo_path, 'currency', bu.currency, 'timezone', public.branch_tz(b.id), 'country_code', bu.country_code,
      'slug', case when coalesce((b.settings ->> 'online_booking')::boolean, false) then b.booking_slug end,
      'cancel_cutoff_hours', v_cutoff,
      -- For Change Time: the salon's open days and today, as on the booking page.
      'open_days', coalesce(b.opening_hours -> 'days', '[0,1,2,3,4,5,6]'::jsonb),
      'today', public.branch_today(b.id), 'open_dates', public.open_dates(b.id),
      'notices', public.hours_ahead(b.id, 14)))
    || coalesce((select jsonb_build_object('home', jsonb_build_object('address', h.address, 'fee_minor', h.fee_minor,
                   'on_my_way_at', h.on_my_way_at, 'arrived_at', h.arrived_at))
                 from home_visits h where h.appointment_id = a.id), '{}'::jsonb)
    || case when a.pet_id is not null then jsonb_build_object('pets', public.booking_pets(a)) else '{}'::jsonb end;
end;
$function$;
CREATE FUNCTION public.old_help_setup_checks_for(p_branch uuid, p_role text) returns text[]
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
    if public.plan_has(biz, 'loyalty') and not exists (select 1 from loyalty_settings s where s.business_id = biz and (s.stamps_on or s.points_on)
                     and (s.all_branches or exists (select 1 from loyalty_branches lb
                                                    where lb.business_id = biz and lb.branch_id = p_branch))) then
      out := out || 'loyalty_off'::text;
    end if;
    if public.plan_has(biz, 'packages') and exists (select 1 from packages p where p.business_id = biz and p.status = 'active' and not p.all_branches
                 and not exists (select 1 from package_branches pb where pb.package_id = p.id)) then
      out := out || 'package_no_branch'::text;
    end if;
    if public.plan_has(biz, 'memberships') and exists (select 1 from memberships p where p.business_id = biz and p.status = 'active' and not p.all_branches
                 and not exists (select 1 from membership_branches pb where pb.membership_id = p.id)) then
      out := out || 'membership_no_branch'::text;
    end if;
    if public.plan_has(biz, 'packages') and not exists (select 1 from packages p where p.business_id = biz and p.status = 'active'
                     and (p.all_branches or exists (select 1 from package_branches pb
                                                    where pb.package_id = p.id and pb.branch_id = p_branch)))
       and not exists (select 1 from memberships p where p.business_id = biz and p.status = 'active'
                     and (p.all_branches or exists (select 1 from membership_branches pb
                                                    where pb.membership_id = p.id and pb.branch_id = p_branch))) then
      out := out || 'nothing_on_sale'::text;
    end if;
    if not public.plan_active(biz) then out := out || 'plan_inactive'::text; end if;
    -- Home Service is on, but something it needs is missing.
    if public.home_on(p_branch) then
      if b.lat is null then
        out := out || 'home_no_pin'::text;
      elsif not exists (select 1 from service_areas where branch_id = p_branch and active) then
        out := out || 'home_no_area'::text;
      end if;
      if not exists (select 1 from services where business_id = biz and status = 'active' and place in ('home', 'both')) then
        out := out || 'home_no_service'::text;
      end if;
    end if;
  end if;

  -- Yesterday had sales but was not closed (a day with no sales is not flagged).
  if p_role in ('owner', 'manager', 'cashier')
     and exists (select 1 from sales where branch_id = p_branch and business_date = yesterday)
     and not public.no_closing_needed(p_branch, yesterday)
     and not exists (select 1 from cash_closings where branch_id = p_branch and business_date = yesterday
                       and status <> 'draft') then
    out := out || 'no_closing_yesterday'::text;
  end if;
  return out;
end;
$$;
-- A month of ordinary work: named tips, refunds, card, wallet, two closings and one that waits.
select pg_temp.as_admin();
update branches set booking_slug = 'corner-155', settings = settings || '{"online_booking":true}' where id = pg_temp.s('br');
insert into branch_week_hours (business_id, branch_id, weekday, hours) select pg_temp.s('b'), pg_temp.s('br'), d, '[[540, 1320]]' from generate_series(0, 6) d;
insert into services (business_id, category_id, name, price_minor, duration_min, tax_category)
select pg_temp.s('b'), (select id from service_categories where business_id = pg_temp.s('b') order by id limit 1), 'Trim', 3000, 30, 'hair_service';
select pg_temp.put('trim', (select id::text from services where business_id = pg_temp.s('b') and name = 'Trim'));
create temp table asked (n int, u text, p jsonb);
create function pg_temp.sale_p(p_lines jsonb, p_method text, p_paid bigint, p_more jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_object('branch_id', pg_temp.s('br'), 'lines', p_lines, 'payments', pg_temp.pay(p_method, p_paid)) || p_more $$;
insert into asked values
  (1, 'b2', pg_temp.sale_p(jsonb_build_array(pg_temp.line(5000, 'sami')), 'cash', 5000)),
  (2, 'b2', pg_temp.sale_p(jsonb_build_array(pg_temp.line(5000, 'sami'), pg_temp.line(2500, 'tariq')), 'card', 8000, jsonb_build_object('tip_minor', 500, 'tip_employee_id', pg_temp.s('tariq')))),
  (3, 'a0', pg_temp.sale_p(jsonb_build_array(pg_temp.line(5000, 'sami')), 'cash', 5300, jsonb_build_object('tip_minor', 300, 'employee_id', pg_temp.s('sami')))),
  (4, 'b3', pg_temp.sale_p(jsonb_build_array(pg_temp.line(4000)), 'cash', 4200, '{"tip_minor":200}')),
  (5, 'b1', pg_temp.sale_p(jsonb_build_array(pg_temp.line(4000)), 'wallet', 4000)),
  (6, 'b2', pg_temp.sale_p(jsonb_build_array(pg_temp.line(4000, 'sami')), 'cash', 1)),
  (7, 'b2', pg_temp.sale_p(jsonb_build_array(pg_temp.line(4000, 'sami')), 'cash', 4100, jsonb_build_object('tip_minor', 100, 'tip_employee_id', gen_random_uuid()))),
  (8, 'b2', pg_temp.sale_p(jsonb_build_array(jsonb_build_object('kind', 'service', 'service_id', pg_temp.s('trim'), 'employee_id', pg_temp.s('sami'), 'qty', 2)), 'cash', 5500, '{"discount_minor":500}'));
-- What one version writes for one sale, and then taken back.
create function pg_temp.sale_by(p_fn text, p_user text, p jsonb) returns text language plpgsql as $$
declare v uuid; r text;
begin
  begin
    perform pg_temp.as_user(p_user);
    execute format('select (public.%I($1) ->> ''sale_id'')::uuid', p_fn) into v using p;
    perform pg_temp.as_admin();
    r := (select (to_jsonb(s) - array['id', 'receipt_token'])::text from sales s where s.id = v)
      || (select string_agg((to_jsonb(l) - array['id', 'sale_id'])::text, ' ' order by (to_jsonb(l) - array['id', 'sale_id'])::text) from sale_lines l where l.sale_id = v)
      || coalesce((select string_agg((to_jsonb(y) - array['id', 'sale_id'])::text, ' ' order by (to_jsonb(y) - array['id', 'sale_id'])::text) from sale_payments y where y.sale_id = v), '')
      || (select string_agg(a.code || ' ' || l.debit_minor || ' ' || l.credit_minor, ' ' order by a.code, l.debit_minor, l.credit_minor)
          from journal_entries j join journal_lines l on l.entry_id = j.id join accounts a on a.id = l.account_id where j.source_id = v);
    raise exception using errcode = 'P0099', message = coalesce(r, 'nothing');
  exception when others then
    r := sqlstate || ' ' || sqlerrm;
  end;
  perform pg_temp.as_admin();
  return r;
end $$;
select is(pg_temp.sale_by('create_sale', u, p), pg_temp.sale_by('old_create_sale', u, p), 'checkout ' || n || ': the same lines, tip, payments and books') from asked order by n;
select is((select string_agg(n::text, ' ' order by n) from asked where pg_temp.sale_by('create_sale', u, p) like 'P0099 {%'), '1 2 3 4 5 8', 'six were sales; two are refused by both');
do $$ declare x record; v text; begin
  for x in select * from asked where n in (1, 2, 3, 4, 5, 8) order by n loop
    perform pg_temp.as_user(x.u);
    v := create_sale(x.p) ->> 'sale_id';
    perform pg_temp.put('sale' || x.n, v);
  end loop;
end $$;
select pg_temp.as_user('b1');
select refund_sale(jsonb_build_object('sale_id', pg_temp.s('sale3'), 'amount_minor', 2000, 'method', 'cash', 'reason', 'Part back'));
select pg_temp.as_admin();
select pg_temp.move('sale1', 9), pg_temp.move('sale3', 3), pg_temp.move('sale4', 2), pg_temp.move('sale8', 1);
update refunds set business_date = pg_temp.today() - 3 where sale_id = pg_temp.s('sale3');
update journal_entries set business_date = pg_temp.today() - 3 where source_id in (select id from refunds where sale_id = pg_temp.s('sale3'));
select pg_temp.as_user('a0');
select pg_temp.put('run', generate_payroll(pg_temp.s('b'), to_char(pg_temp.today(), 'YYYY-MM'))::text);

-- ── A cash count by each version: everything it keeps, and then taken back ──────────────────────────────────────────
create function pg_temp.count_by(p_fn text, p_user text, p_days int, p_off bigint, p_more jsonb) returns text language plpgsql as $$
declare v bigint; r text; c jsonb;
begin
  begin
    perform pg_temp.as_admin();
    v := public.drawer_cash_on(pg_temp.s('br'), pg_temp.today() - p_days) + p_off;
    perform pg_temp.as_user(p_user);
    execute format('select public.%I($1)', p_fn) into c using jsonb_build_object('branch_id', pg_temp.s('br'), 'business_date', pg_temp.today() - p_days,
      'counted_cash_minor', v, 'submit', true, 'drawer_closed_confirmed', true) || p_more;
    perform pg_temp.as_admin();
    r := (select (to_jsonb(k) - 'id')::text from cash_closings k where k.id = (c ->> 'id')::uuid)
      || coalesce((select string_agg(x.summary, ' | ' order by x.summary) from audit_log x where x.entity_id = (c ->> 'id')::uuid), '')
      || coalesce((select string_agg(n.member_id || n.title || n.body, ' | ' order by n.member_id, n.title) from notifications n where n.business_id = pg_temp.s('b')), '')
      || coalesce((select string_agg(a.code || ' ' || l.debit_minor || ' ' || l.credit_minor, ' ' order by a.code, l.debit_minor, l.credit_minor)
          from journal_entries j join journal_lines l on l.entry_id = j.id join accounts a on a.id = l.account_id where j.source_id = (c ->> 'id')::uuid), '');
    raise exception using errcode = 'P0099', message = coalesce(r, 'nothing');
  exception when others then
    r := sqlstate || ' ' || sqlerrm;
  end;
  perform pg_temp.as_admin();
  return r;
end $$;
create temp table counts (what text, u text, days int, off bigint, more jsonb);
insert into counts values
  ('exact', 'b2', 9, 0, '{}'), ('exact, approved at once', 'a0', 9, 0, '{"approve":true}'), ('a little short', 'b1', 9, -499, '{}'),
  ('short, no reason', 'b1', 9, -500, '{}'), ('short, with a reason', 'b1', 9, -500, '{"reason":"Change given twice"}'), ('too much, with a reason', 'a0', 9, 3000, '{"approve":true,"reason":"Coins from the owner"}'),
  ('just under the big limit', 'b1', 9, 9999, '{"reason":"Coins from the owner"}'), ('cash taken to the bank', 'a0', 9, 0, '{"approve":true,"taken_out_minor":1000,"taken_out_to":"bank"}'),
  ('not confirmed', 'b2', 9, 0, '{"drawer_closed_confirmed":false}'), ('a draft', 'b2', 9, -4000, '{"submit":false}'), ('a day to come', 'a0', -1, 0, '{}'), ('a stylist', 'b3', 9, 0, '{}'), ('another salon', 'c0', 9, 0, '{}');
select is(pg_temp.count_by('submit_cash_count', u, days, off, more), pg_temp.count_by('old_submit_cash_count', u, days, off, more), 'a cash count, ' || what || ': the same') from counts;
select is((select count(*)::int from counts where pg_temp.count_by('submit_cash_count', u, days, off, more) like 'P0099 {%'), 8, 'eight were kept, five refused by both');

-- ── Every question, by everyone who may ask it, less what is new ────────────────────────────────────────────────────
create function pg_temp.less(p jsonb) returns jsonb language sql immutable as $$
  select case jsonb_typeof(p)
    when 'object' then (select coalesce(jsonb_object_agg(k, pg_temp.less(v)), '{}') from jsonb_each(p) x(k, v)
      where k not in ('no_bill', 'tips_refunded_minor', 'commission_draft_minor', 'commission_now_minor', 'net_draft_minor', 'net_now_minor', 'needs_owner', 'day_notes', 'day_state', 'counted_with', 'hours_set'))
    when 'array' then (select coalesce(jsonb_agg(pg_temp.less(v) order by o), '[]') from jsonb_array_elements(p) with ordinality x(v, o)) else p end $$;
create function pg_temp.ask(p_user text, p_sql text) returns text language plpgsql as $$
declare r text;
begin
  if p_user = 'anon' then perform pg_temp.as_anon(); else perform pg_temp.as_user(p_user); end if;
  begin
    execute 'select string_agg(pg_temp.less(to_jsonb(x))::text, '' ; '') from (' || p_sql || ') x' into r;
  exception when others then
    r := sqlstate || ' ' || replace(sqlerrm, 'function old_', 'function ');
  end;
  perform pg_temp.as_admin();
  return coalesce(r, '(empty)');
end $$;
select pg_temp.as_user('b2');
select pg_temp.put('ap', create_appointment(jsonb_build_object('branch_id', pg_temp.s('br'), 'kind', 'booking', 'customer_name', 'Rania', 'employee_id', pg_temp.s('sami'),
  'service_ids', jsonb_build_array(pg_temp.s('trim')), 'scheduled_at', ((pg_temp.today() + 2)::text || ' 11:00')::timestamp at time zone 'Asia/Dubai'))::text);
select pg_temp.as_admin();
create function pg_temp.checks(p_old boolean, p_role text) returns text[] language sql security definer as $$
  select case when p_old then public.old_help_setup_checks_for(pg_temp.s('br'), p_role) else public.help_setup_checks_for(pg_temp.s('br'), p_role) end $$;
create temp table questions (what text, q text, a text);
insert into questions
select 'the month''s report', format('select %%sreport_monthly(%L, %L) as v', pg_temp.s('br'), to_char(pg_temp.today(), 'YYYY-MM')), null
union all select 'payroll since it was made', format('select %%spayroll_changes(%L) as v', pg_temp.s('run')), null
union all select 'Home', format('select %%sdashboard_today(%L) as v', pg_temp.s('br')), null
union all select 'the Summary', format('select %%sowner_control(%L) as v', pg_temp.s('br')), null
union all select 'Cash Closing ' || d || ' days ago', format('select %%sclosing_preview(%L, pg_temp.today() - %s) as v', pg_temp.s('br'), d), null from unnest(array[0, 1, 2, 3, 4, 9]) d
union all select 'the last 30 days', format('select business_date, status, closing_id, expected_cash_minor, counted_cash_minor, variance_minor, reason from %%sclosing_history(%L, 30)', pg_temp.s('br')), null
union all select 'the closing report', format('select business_date, status, expected_minor, counted_minor, variance_minor, taken_out_minor, reason, counted_by, approved_by from %%sreport_closing(%L, %L)', pg_temp.s('br'), to_char(pg_temp.today(), 'YYYY-MM')), null
union all select 'the booking page', 'select %spublic_booking_page(''corner-155'') as v', null
union all select 'a customer''s booking', format('select %%spublic_booking(%L) - ''remind'' as v', (select booking_token from appointments where id = pg_temp.s('ap'))), null;
create function pg_temp.compare(p_when text) returns setof text language sql as $$
  select is(pg_temp.ask(u, format(q, 'public.')), pg_temp.ask(u, format(q, 'public.old_')), p_when || ', ' || what || ', asked by ' || u)
  from questions, unnest(array['a0', 'b1', 'b2', 'b3', 'b5', 'c0', 'anon']) u
  union all select is(pg_temp.checks(false, r), pg_temp.checks(true, r), p_when || ', what Help checks for the ' || r) from unnest(array['owner', 'manager', 'cashier']) r $$;
-- The kept ones are open to the same people as today's.
do $$ declare f record; begin
  for f in select o.oid::regprocedure as old, n.oid as now from pg_proc o join pg_proc n on n.proname = substr(o.proname, 5) and n.pronamespace = o.pronamespace
           where o.pronamespace = 'public'::regnamespace and o.proname like 'old\_%' loop
    if not has_function_privilege('anon', f.now, 'execute') then execute format('revoke execute on function %s from public, anon', f.old); end if;
    if has_function_privilege('authenticated', f.now, 'execute') then execute format('grant execute on function %s to authenticated', f.old); end if;
  end loop;
end $$;
-- Today has card and wallet sales only; every earlier day has cash, and the days close in order.
select pg_temp.compare('nothing closed');
do $$ declare d int; begin
  foreach d in array array[9, 3] loop
    perform pg_temp.as_user('a0');
    perform submit_cash_count(jsonb_build_object('branch_id', pg_temp.s('br'), 'business_date', pg_temp.today() - d, 'counted_cash_minor', expected_cash(pg_temp.s('br'), pg_temp.today() - d),
      'submit', true, 'approve', true, 'drawer_closed_confirmed', true));
  end loop;
  perform submit_cash_count(jsonb_build_object('branch_id', pg_temp.s('br'), 'business_date', pg_temp.today() - 2, 'counted_cash_minor', expected_cash(pg_temp.s('br'), pg_temp.today() - 2) - 700,
      'submit', true, 'drawer_closed_confirmed', true, 'reason', 'Change given twice'));
end $$;
select pg_temp.as_admin();
select pg_temp.compare('two closed and one waiting');
select ok(pg_temp.ask('a0', (select format(q, 'public.') from questions where what = 'the last 30 days')) like '%approved%', 'and the answers are not empty');
-- Approving the one that waits, by each version.
create function pg_temp.approve_by(p_fn text, p_user text) returns text language plpgsql as $$
declare v uuid := (select id from cash_closings where branch_id = pg_temp.s('br') and status = 'pending_approval'); r text;
begin
  begin
    perform pg_temp.as_user(p_user);
    execute format('select public.%I($1)', p_fn) using v;
    perform pg_temp.as_admin();
    r := (select to_jsonb(k)::text from cash_closings k where k.id = v) || (select string_agg(x.summary, ' | ' order by x.summary) from audit_log x where x.entity_id = v);
    raise exception using errcode = 'P0099', message = r;
  exception when others then
    r := sqlstate || ' ' || sqlerrm;
  end;
  perform pg_temp.as_admin();
  return r;
end $$;
select is(pg_temp.approve_by('approve_cash_closing', u), pg_temp.approve_by('old_approve_cash_closing', u), 'approving it, by ' || u || ': the same') from unnest(array['a0', 'b1', 'b2', 'b5', 'c0']) u;
select ok(pg_temp.approve_by('approve_cash_closing', 'a0') like 'P0099 {%', 'and the owner''s was an approval');
select * from finish();
rollback;
