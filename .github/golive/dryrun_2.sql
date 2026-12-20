-- Dry run of step 2 (20261220000172_release31_customers.sql, 20261220000173_release31_catalog.sql, 20261220000174_release31_sale.sql, 20261220000175_release31_stylist_numbers.sql): everything in one
-- transaction, checked, then rolled back by a forced error. Nothing stays.
begin isolation level repeatable read;
create temp table _fp as select
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.sales t) as fp_sales,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.sale_lines t) as fp_sale_lines,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.sale_payments t) as fp_sale_payments,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.refunds t) as fp_refunds,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.journal_entries t) as fp_journal_entries,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.journal_lines t) as fp_journal_lines,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.stock_movements t) as fp_stock_movements,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.loyalty_entries t) as fp_loyalty_entries,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['number']::text[])::text, ',' order by t.id::text)), '') from public.customers t) as fp_customers,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['services_checked_at']::text[])::text, ',' order by t.id::text)), '') from public.businesses t) as fp_businesses,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.services t) as fp_services,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['points_earn', 'points_earn_minor']::text[])::text, ',' order by t.business_id::text)), '') from public.loyalty_settings t) as fp_loyalty_settings,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.business_id::text || t.service_id::text)), '') from public.loyalty_services t) as fp_loyalty_services,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['daily_limit', 'joining_fee_minor', 'max_pause_days', 'min_months', 'terms']::text[])::text, ',' order by t.id::text)), '') from public.memberships t) as fp_memberships,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['daily_limit', 'joining_fee_minor', 'max_pause_days', 'min_months', 'notes', 'terms']::text[])::text, ',' order by t.id::text)), '') from public.customer_memberships t) as fp_customer_memberships,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.membership_periods t) as fp_membership_periods,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.packages t) as fp_packages,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.customer_packages t) as fp_customer_packages,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.gift_cards t) as fp_gift_cards,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.audit_log t) as fp_audit_log;
create temp table _acl as select p.proname, p.proacl::text from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('cancel_membership', 'create_sale', 'customer_balances', 'customer_benefits', 'membership_json', 'membership_state', 'public_receipt', 'refund_loyalty_preview', 'refund_sale', 'save_loyalty', 'save_membership', 'save_service');
-- Release 3.1 (Arafath's brief of 20 Dec 2026, part H): customers easy to tell apart and easy to recognise.
-- * 27. A customer number for every customer, per salon, shown as C-0042 in every language (choice 1): existing
--   customers numbered in the order they were added, then each new one the next number. Never reused or changed. A
--   merged customer keeps its row and its number (it points at the customer kept: customer_now), so the other number
--   finds her.
-- * 28. The same phone on two customers: the New Customer and Edit forms ask who has it (customers_with_phone).
-- * 29. A digital card: a private link with a long random code (as receipt links); "New Card Link" replaces it, and the
--   old link stops working. Signed-in staff of the salon who open it get her profile (card_customer). What the card
--   shows is read by public_card (migration 173, with the membership's new rules).

-- 27. Customer numbers ---------------------------------------------------------------------------------------------
create table public.customer_counters (
  business_id uuid primary key references public.businesses (id) on delete cascade,
  next_number int not null check (next_number >= 1)
);
alter table public.customer_counters enable row level security;
revoke all on public.customer_counters from anon, authenticated;

alter table public.customers add column number int;
-- In the order they were added (merged and deleted customers too: their numbers are never given again).
update public.customers c set number = x.n
from (select id, row_number() over (partition by business_id order by created_at, id) as n from public.customers) x
where x.id = c.id;
insert into public.customer_counters (business_id, next_number)
select b.id, coalesce((select max(number) from public.customers c where c.business_id = b.id), 0) + 1
from public.businesses b;
alter table public.customers alter column number set not null;
create unique index customers_number on public.customers (business_id, number);

-- A new customer, however it is added (the customer book, a booking link, a walk-in, an import): the salon's next
-- number. The number never changes afterwards.
create function public.customer_number_rule() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    insert into customer_counters as k (business_id, next_number) values (new.business_id, 2)
    on conflict (business_id) do update set next_number = k.next_number + 1
    returning next_number - 1 into new.number;
  else
    new.number := old.number;
  end if;
  return new;
end;
$$;
revoke execute on function public.customer_number_rule() from public, anon, authenticated;
create trigger customers_number before insert or update on public.customers
  for each row execute function public.customer_number_rule();

-- C-0042: at least four digits, more when the salon passes 9,999. The same in every language (as sale numbers).
create function public.customer_no(p_number int) returns text
language sql immutable set search_path = public as $$
  select 'C-' || lpad(p_number::text, greatest(4, length(p_number::text)), '0')
$$;
grant execute on function public.customer_no(int) to authenticated;

-- Search by number ("C-0042", "c42" or "42"): the customer it is now (a merged customer's number finds the one kept);
-- null when there is none or she was deleted.
create function public.customer_by_number(p_branch uuid, p_number int) returns uuid
language plpgsql stable security definer set search_path = public as $$
declare
  m members := public.require_can(p_branch, 'viewCustomers');
begin
  return public.customer_now(m.business_id,
    (select id from customers where business_id = m.business_id and number = p_number));
end;
$$;
revoke execute on function public.customer_by_number(uuid, int) from public, anon;
grant execute on function public.customer_by_number(uuid, int) to authenticated;

-- 28. Who already has this phone ------------------------------------------------------------------------------------
-- The customers in the book (not merged or deleted) with this phone, the one being edited left out: [{id, name,
-- number}]. The phone is tidied as saved (the salon's country), then compared digit for digit, so "050 123 4567" finds
-- "+971 50 123 4567". An unreadable phone finds nobody (the form says what is wrong with it when saving).
create function public.customers_with_phone(p_branch uuid, p_phone text, p_except uuid default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  m members := public.require_can(p_branch, 'manageCustomers');
  v_digits text;
begin
  v_digits := regexp_replace(coalesce(public.phone_or_null(p_phone,
                (select country_code from businesses where id = m.business_id)), ''), '\D', '', 'g');
  if length(v_digits) < 7 then
    return '[]'::jsonb;
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'number', c.number)
                                    order by c.number)
                   from customers c
                   where c.business_id = m.business_id and c.merged_into is null and c.deleted_at is null
                     and c.id is distinct from p_except and c.phone is not null
                     and regexp_replace(c.phone, '\D', '', 'g') = v_digits), '[]'::jsonb);
end;
$$;
revoke execute on function public.customers_with_phone(uuid, text, uuid) from public, anon;
grant execute on function public.customers_with_phone(uuid, text, uuid) to authenticated;

-- 29. The card's private link -------------------------------------------------------------------------------------
-- One live link per customer; a replaced one is kept (replaced_at) so an old link says "ask the salon for a new one".
create table public.customer_cards (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  customer_id uuid not null references public.customers (id) on delete cascade,
  -- 18 random bytes, URL-safe base64: 24 characters, as receipt links.
  token text not null unique default translate(encode(extensions.gen_random_bytes(18), 'base64'), '+/', '-_'),
  created_by uuid references public.members (id) on delete set null,
  created_at timestamptz not null default now(),
  replaced_at timestamptz
);
create unique index customer_cards_live on public.customer_cards (customer_id) where replaced_at is null;
alter table public.customer_cards enable row level security;
-- Read and written only through the functions below.
revoke all on public.customer_cards from anon, authenticated;

-- The customer's card link token, made the first time it is asked for. p_new: "New Card Link", the old link stops
-- working (in the activity log).
create function public.customer_card(p_branch uuid, p_customer uuid, p_new boolean default false) returns text
language plpgsql security definer set search_path = public as $$
declare
  m members := public.require_can(p_branch, 'manageCustomers');
  c customers;
  v_token text;
begin
  select * into c from customers where id = public.customer_now(m.business_id, p_customer) for update;
  if c.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if p_new then
    update customer_cards set replaced_at = now() where customer_id = c.id and replaced_at is null;
    perform public.write_audit(m.business_id, p_branch, m.id, 'update', 'customer', c.id,
      'Made a new card link for ' || c.name || ' (' || public.customer_no(c.number) || ')');
  else
    select token into v_token from customer_cards where customer_id = c.id and replaced_at is null;
    if v_token is not null then
      return v_token;
    end if;
  end if;
  insert into customer_cards (business_id, customer_id, created_by) values (m.business_id, c.id, m.id)
  returning token into v_token;
  return v_token;
end;
$$;
revoke execute on function public.customer_card(uuid, uuid, boolean) from public, anon;
grant execute on function public.customer_card(uuid, uuid, boolean) to authenticated;

-- The card's QR scanned by someone signed in: the customer, when they work for her salon and may see customers;
-- otherwise null and the card opens as the customer sees it.
create function public.card_customer(p_token text) returns uuid
language plpgsql stable security definer set search_path = public as $$
declare
  k customer_cards;
begin
  if auth.uid() is null or p_token is null or p_token !~ '^[A-Za-z0-9_-]{24}$' then
    return null;
  end if;
  select * into k from customer_cards where token = p_token and replaced_at is null;
  if k.id is null or k.business_id not in (select public.my_business_ids_can('viewCustomers')) then
    return null;
  end if;
  return public.customer_now(k.business_id, k.customer_id);
end;
$$;
revoke execute on function public.card_customer(text) from public, anon;
grant execute on function public.card_customer(text) to authenticated;

-- Release 3.1 (Arafath's brief of 20 Dec 2026, parts B, D, F and H; choices agreed the same day).
-- * B. Packages and memberships: what stopped selling can be sold again; each one's active and sold counts.
-- * D. Loyalty points in the salon's own numbers: "Earn 200 points for every QAR 200" (points_earn for every
--   points_earn_minor), whole numbers only. The old rate (points per 1 of the currency) is filled from it and kept for
--   older screens; the salon on live keeps its rule exactly.
-- * F. Services: Delete for a service never sold, booked or used in a package, membership or recipe (choice 6),
--   Archive otherwise; "Earns Stamps" on the service form, the Loyalty page's list; "Check Your Services" is done once a
--   service is changed, added or deleted, or the starter-services note is closed (Got It).
-- * H 30. The Member badge: each customer's membership and its state (Active, Due Soon, Grace, Paused, Paused Until).
-- * H 31. Membership rules on the plan, all optional: terms; visits a day (Unlimited); a joining fee (charged with the
--   first month, migration 174); minimum months (before them only the owner can cancel, with a reason: choice 5);
--   pause days a year: the owner or a manager pauses a membership from today for some days, its due date and grace move
--   by the same days, and no visit can be used while it is paused ("Paused Until …" in grey: choice 3).
-- * H 32. The member's details on the profile: start, months paid with their receipts, who sold it and where, notes.
-- * H 29. What the card shows (public_card): the salon, the customer and her number, the membership and its state,
--   visits left this month, the next payment, terms, stamps, points and gift card balance, in the salon's language.

-- B. Packages and memberships --------------------------------------------------------------------------------------
create function public.sell_again_package(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  k packages;
  m members;
begin
  select * into k from packages where id = p_id and status = 'deleted';
  if k.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  m := public.require_can_business(k.business_id, 'managePrepaid');
  update packages set status = 'active', updated_at = now() where id = k.id;
  perform public.write_audit(k.business_id, null, m.id, 'update', 'package', k.id, 'Started selling package ' || k.name || ' again',
    public.package_json(k.id) || '{"status":"deleted"}', public.package_json(k.id));
end;
$$;

create function public.sell_again_membership(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  k memberships;
  m members;
begin
  select * into k from memberships where id = p_id and status = 'deleted';
  if k.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  m := public.require_can_business(k.business_id, 'managePrepaid');
  update memberships set status = 'active', updated_at = now() where id = k.id;
  perform public.write_audit(k.business_id, null, m.id, 'update', 'membership', k.id,
    'Started selling membership ' || k.name || ' again',
    public.membership_json(k.id) || '{"status":"deleted"}', public.membership_json(k.id));
end;
$$;

-- Each package's and membership's customers: {packages: {id: {active, sold}}, memberships: {id: {active, sold}}}.
-- Active: a package still running with sessions left; a membership not cancelled.
create function public.prepaid_counts(p_business uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  m members := public.require_can_business(p_business, 'managePrepaid');
  v_today date := public.business_today(p_business);
begin
  return jsonb_build_object(
    'packages', coalesce((select jsonb_object_agg(x.package_id, jsonb_build_object('active', x.active, 'sold', x.sold))
                          from (select package_id,
                                       count(*) filter (where status = 'active'
                                                          and (valid_until is null or valid_until >= v_today)) as active,
                                       count(*) as sold
                                from customer_packages where business_id = p_business and package_id is not null
                                group by package_id) x), '{}'::jsonb),
    'memberships', coalesce((select jsonb_object_agg(x.membership_id, jsonb_build_object('active', x.active, 'sold', x.sold))
                             from (select membership_id, count(*) filter (where status = 'active') as active,
                                          count(*) as sold
                                   from customer_memberships where business_id = p_business and membership_id is not null
                                   group by membership_id) x), '{}'::jsonb));
end;
$$;

-- H 31. Membership rules -------------------------------------------------------------------------------------------
alter table public.memberships
  add column terms text check (length(terms) between 1 and 200),
  add column daily_limit int check (daily_limit between 1 and 20),
  add column joining_fee_minor bigint check (joining_fee_minor > 0),
  add column min_months int check (min_months between 2 and 36),
  add column max_pause_days int check (max_pause_days between 1 and 365),
  add constraint memberships_daily_limit check (daily_limit is null or benefit = 'unlimited');
-- A customer's membership keeps the rules it was sold with (as its price and benefit), and her notes.
alter table public.customer_memberships
  add column terms text,
  add column daily_limit int,
  add column joining_fee_minor bigint,
  add column min_months int,
  add column max_pause_days int,
  add column notes text check (length(notes) <= 500);

-- A pause: from starts_on for days, ending before ends_on (starts_on + days).
create table public.membership_pauses (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  customer_membership_id uuid not null references public.customer_memberships (id) on delete cascade,
  starts_on date not null,
  days int not null check (days between 1 and 365),
  ends_on date not null,
  reason text not null,
  created_by uuid references public.members (id) on delete set null,
  created_at timestamptz not null default now(),
  check (ends_on = starts_on + days)
);
create index membership_pauses_membership on public.membership_pauses (customer_membership_id, starts_on);
create trigger membership_pauses_broadcast after insert or update or delete on public.membership_pauses
  for each row execute function public.broadcast_change('business');
create trigger membership_pauses_plan before insert or update on public.membership_pauses
  for each row execute function public.gate_plan();
alter table public.membership_pauses enable row level security;
revoke all on public.membership_pauses from anon;
revoke insert, update, delete, truncate on public.membership_pauses from authenticated;
create policy "salon reads membership pauses" on public.membership_pauses for select to authenticated
  using (business_id in (select public.my_business_ids_can('viewSales')));

-- The last paused day when a pause covers p_date, else null.
create function public.membership_held_until(p_id uuid, p_date date) returns date
language sql stable security definer set search_path = public as $$
  select max(ends_on) - 1 from membership_pauses
  where customer_membership_id = p_id and starts_on <= p_date and p_date < ends_on
$$;
revoke execute on function public.membership_held_until(uuid, date) from public, anon, authenticated;

-- Pause days used in a calendar year (by the day each pause started).
create function public.membership_pause_days(p_id uuid, p_year int) returns int
language sql stable security definer set search_path = public as $$
  select coalesce(sum(days), 0)::int from membership_pauses
  where customer_membership_id = p_id and extract(year from starts_on)::int = p_year
$$;
revoke execute on function public.membership_pause_days(uuid, int) from public, anon, authenticated;

-- A membership on a day, as in migration 167, plus 'held': a paid month running while a pause covers the day. Nothing
-- can be used then; its month (and the due date) was moved on by the pause's days.
create or replace function public.membership_state(p_id uuid, p_date date, out state text, out period_id uuid,
                                                   out visits_left int)
language plpgsql stable security definer set search_path = public as $$
declare
  cm customer_memberships;
  pr membership_periods;
begin
  select * into cm from customer_memberships where id = p_id;
  select * into pr from membership_periods
  where customer_membership_id = p_id and not refunded and starts_on <= p_date
  order by starts_on desc limit 1;
  if pr.id is not null and p_date < pr.ends_on then
    state := case when public.membership_held_until(p_id, p_date) is not null then 'held' else 'active' end;
  elsif cm.status = 'cancelled' then
    state := 'cancelled';
  elsif pr.id is not null and p_date < cm.paid_until + cm.grace_days + 1 then
    state := 'grace';
  else
    state := 'paused';
  end if;
  if state in ('active', 'grace', 'held') then
    period_id := pr.id;
    visits_left := case when pr.visits_allowed is null then null else greatest(pr.visits_allowed - pr.visits_used, 0) end;
  end if;
end;
$$;

-- Pause: {branch_id, customer_membership_id, days, reason}. The owner or a manager, for a membership whose month is
-- running today and whose plan allows pauses, within the year's pause days left. From today: the month in progress and
-- any months paid ahead move on by the days, and so does the due date (and with it the grace days); later months start
-- on the new day of the month. In the activity log.
create function public.pause_membership(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_branch uuid := (p ->> 'branch_id')::uuid;
  m members := public.require_can(v_branch, 'manageBalances');
  cm customer_memberships;
  pr membership_periods;
  st record;
  v_today date := public.branch_today(v_branch);
  v_days int;
  v_left int;
  v_until date;
begin
  if coalesce(p ->> 'days', '') !~ '^[0-9]{1,3}$' then
    raise exception 'invalid_days' using errcode = '22023';
  end if;
  v_days := (p ->> 'days')::int;
  select * into cm from customer_memberships where id = nullif(p ->> 'customer_membership_id', '')::uuid
    and business_id = m.business_id for update;
  if cm.id is null or cm.status <> 'active' then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if length(btrim(coalesce(p ->> 'reason', ''))) < 3 then
    raise exception 'reason_required' using errcode = '22023';
  end if;
  select * into st from public.membership_state(cm.id, v_today);
  if cm.max_pause_days is null or st.state <> 'active' then
    raise exception 'pause_not_allowed' using errcode = '22023';
  end if;
  v_left := cm.max_pause_days - public.membership_pause_days(cm.id, extract(year from v_today)::int);
  if v_days < 1 or v_days > v_left then
    raise exception 'pause_too_long' using errcode = '22023';
  end if;
  select * into pr from membership_periods where id = st.period_id for update;
  update membership_periods set starts_on = starts_on + v_days, ends_on = ends_on + v_days
  where customer_membership_id = cm.id and not refunded and starts_on >= pr.ends_on;
  update membership_periods set ends_on = ends_on + v_days where id = pr.id;
  update customer_memberships set paid_until = paid_until + v_days,
    anchor_day = extract(day from paid_until + v_days)::int
  where id = cm.id;
  insert into membership_pauses (business_id, customer_membership_id, starts_on, days, ends_on, reason, created_by)
  values (m.business_id, cm.id, v_today, v_days, v_today + v_days, btrim(p ->> 'reason'), m.id);
  v_until := v_today + v_days - 1;
  perform public.write_audit(m.business_id, v_branch, m.id, 'update', 'customer_membership', cm.id,
    'Paused ' || cm.name || ' of ' || (select name from customers where id = cm.customer_id) || ' until '
    || to_char(v_until, 'DD Mon YYYY') || ': ' || btrim(p ->> 'reason'),
    jsonb_build_object('due_on', cm.paid_until), jsonb_build_object('due_on', cm.paid_until + v_days, 'days', v_days));
  return jsonb_build_object('paused_until', v_until, 'due_on', cm.paid_until + v_days, 'days_left', v_left - v_days);
end;
$$;
revoke execute on function public.pause_membership(jsonb) from public, anon;
grant execute on function public.pause_membership(jsonb) to authenticated;

-- Notes on a customer's membership (H 32): whoever edits customers.
create function public.set_membership_notes(p_branch uuid, p_id uuid, p_notes text) returns void
language plpgsql security definer set search_path = public as $$
declare
  m members := public.require_can(p_branch, 'manageCustomers');
begin
  if length(coalesce(p_notes, '')) > 500 then
    raise exception 'too_long' using errcode = '22023';
  end if;
  update customer_memberships set notes = nullif(btrim(coalesce(p_notes, '')), '')
  where id = p_id and business_id = m.business_id;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
end;
$$;
revoke execute on function public.set_membership_notes(uuid, uuid, text) from public, anon;
grant execute on function public.set_membership_notes(uuid, uuid, text) to authenticated;

-- Cancel, as in migration 169, with the plan's minimum months (choice 5): before they are paid, only the owner can
-- cancel (always with a reason); the activity log keeps the months paid and the minimum.
create or replace function public.cancel_membership(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_branch uuid := (p ->> 'branch_id')::uuid;
  -- No money back: owner or manager. This month's money back: whoever can refund a sale (Arafath, 17 Dec).
  m members := public.require_can(v_branch, case when coalesce((p ->> 'refund')::boolean, false) then 'refund'
                                                 else 'manageBalances' end);
  cm customer_memberships;
  pr membership_periods;
  sl sale_lines;
  v_today date := public.branch_today(v_branch);
  v_refund boolean := coalesce((p ->> 'refund')::boolean, false);
  v_method payment_method := nullif(p ->> 'method', '')::payment_method;
  v_out jsonb;
  v_incl boolean;
  v_paid int;
begin
  select * into cm from customer_memberships where id = (p ->> 'customer_membership_id')::uuid
    and business_id = m.business_id for update;
  if cm.id is null or cm.status <> 'active' then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if length(btrim(coalesce(p ->> 'reason', ''))) < 3 then
    raise exception 'reason_required' using errcode = '22023';
  end if;
  select count(*)::int into v_paid from membership_periods where customer_membership_id = cm.id and not refunded;
  if cm.min_months is not null and v_paid < cm.min_months and m.role <> 'owner' then
    raise exception 'min_months' using errcode = '42501';
  end if;
  if v_refund then
    if v_method is null or v_method = 'bank' then
      raise exception 'invalid_payment' using errcode = '22023';
    end if;
    select * into pr from membership_periods where customer_membership_id = cm.id and not refunded
      and starts_on <= v_today and v_today < ends_on for update;
    if pr.id is null then
      raise exception 'nothing_to_refund' using errcode = '22023';
    end if;
    select * into sl from sale_lines where membership_period_id = pr.id and kind = 'membership';
    v_incl := coalesce((select (tax_snapshot ->> 'inclusive')::boolean from sales where id = pr.sale_id), true);
    v_out := public.prepaid_refund(m.id, v_branch, pr.sale_id, pr.value_minor,
      (select coalesce(jsonb_agg(jsonb_build_object('code', x ->> 'code', 'rate', (x ->> 'rate')::numeric,
                                                    'amount', (x ->> 'amount')::bigint,
                                                    'base', case when sl.vat_minor = 0 then 0 else
                                                      round((case when v_incl then sl.net_minor else sl.net_minor - sl.vat_minor end)
                                                            * (x ->> 'amount')::numeric / sl.vat_minor)::bigint end)), '[]')
       from jsonb_array_elements(coalesce(sl.tax_codes, '[]')) x),
      v_method, p ->> 'reason', 'service_revenue', null, pr.id, nullif(p ->> 'idempotency_key', ''),
      nullif(p ->> 'approval_id', '')::uuid);
    update membership_periods set refunded = true where id = pr.id;
    -- Later months paid ahead are refunded the same way, one by one, by the owner; this month ends today.
    update customer_memberships set paid_until = v_today where id = cm.id;
  end if;
  update customer_memberships set status = 'cancelled', cancelled_on = v_today where id = cm.id;
  perform public.write_audit(cm.business_id, v_branch, m.id, 'update', 'customer_membership', cm.id,
    'Cancelled membership ' || cm.name || ' for ' || (select name from customers where id = cm.customer_id) || ': '
    || btrim(p ->> 'reason'), null,
    jsonb_build_object('refund', v_out, 'months_paid', v_paid, 'min_months', cm.min_months));
  return coalesce(v_out, '{}'::jsonb) || jsonb_build_object('cancelled', true);
end;
$$;

-- What the activity log keeps of a membership plan, now with its rules.
create or replace function public.membership_json(p_id uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('name', m.name, 'monthly_price_minor', m.monthly_price_minor, 'benefit', m.benefit,
    'visits_per_month', m.visits_per_month, 'value_per_visit_minor', m.value_per_visit_minor,
    'percent_bps', m.percent_bps, 'all_services', m.all_services, 'grace_days', m.grace_days,
    'carry_over', m.carry_over, 'all_branches', m.all_branches, 'status', m.status,
    'terms', m.terms, 'daily_limit', m.daily_limit, 'joining_fee_minor', m.joining_fee_minor,
    'min_months', m.min_months, 'max_pause_days', m.max_pause_days,
    'service_ids', (select coalesce(jsonb_agg(s.service_id order by s.service_id), '[]')
                    from membership_services s where s.membership_id = m.id),
    'branch_ids', (select coalesce(jsonb_agg(x.branch_id order by x.branch_id), '[]')
                   from membership_branches x where x.membership_id = m.id))
  from memberships m where m.id = p_id
$$;

-- Save a membership, as in migration 166, with the rules: {…, terms?, daily_limit? (Unlimited), joining_fee_minor?,
-- min_months?, max_pause_days?}; empty means none.
create or replace function public.save_membership(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_business uuid := (p ->> 'business_id')::uuid;
  m members := public.require_can_business(v_business, 'managePrepaid');
  v_id uuid := nullif(p ->> 'id', '')::uuid;
  v_all boolean := coalesce((p ->> 'all_branches')::boolean, true);
  v_benefit text := p ->> 'benefit';
  v_every boolean := v_benefit = 'percent_off' and coalesce((p ->> 'all_services')::boolean, false);
  v_before jsonb;
  v_name text := btrim(coalesce(p ->> 'name', ''));
  v_terms text := nullif(btrim(coalesce(p ->> 'terms', '')), '');
  v_daily int;
  v_fee bigint;
  v_min int;
  v_pause int;
begin
  if length(v_name) < 2 or length(v_name) > 80 then
    raise exception 'name_required' using errcode = '22023';
  end if;
  if coalesce((p ->> 'monthly_price_minor')::bigint, 0) <= 0 then
    raise exception 'invalid_amount' using errcode = '22023';
  end if;
  if v_benefit is null or v_benefit not in ('visits', 'unlimited', 'percent_off')
     or (v_benefit = 'visits' and coalesce((p ->> 'visits_per_month')::int, 0) not between 1 and 100)
     or (v_benefit = 'unlimited' and coalesce((p ->> 'value_per_visit_minor')::bigint, -1) < 0)
     or (v_benefit = 'percent_off' and coalesce((p ->> 'percent_bps')::int, 0) not between 1 and 10000) then
    raise exception 'invalid_benefit' using errcode = '22023';
  end if;
  -- The rules: whole numbers in range, or none.
  if coalesce(nullif(p ->> 'daily_limit', ''), '1') !~ '^[0-9]{1,2}$'
     or coalesce(nullif(p ->> 'joining_fee_minor', ''), '1') !~ '^[0-9]{1,12}$'
     or coalesce(nullif(p ->> 'min_months', ''), '2') !~ '^[0-9]{1,2}$'
     or coalesce(nullif(p ->> 'max_pause_days', ''), '1') !~ '^[0-9]{1,3}$' then
    raise exception 'invalid_rules' using errcode = '22023';
  end if;
  v_daily := case when v_benefit = 'unlimited' then nullif(p ->> 'daily_limit', '')::int end;
  v_fee := nullif(nullif(p ->> 'joining_fee_minor', '')::bigint, 0);
  v_min := nullif(p ->> 'min_months', '')::int;
  v_pause := nullif(nullif(p ->> 'max_pause_days', '')::int, 0);
  if coalesce(v_daily, 1) not between 1 and 20 or coalesce(v_min, 2) not between 2 and 36
     or coalesce(v_pause, 1) not between 1 and 365 or length(coalesce(v_terms, '')) > 200 then
    raise exception 'invalid_rules' using errcode = '22023';
  end if;
  if not v_every and (jsonb_typeof(p -> 'service_ids') <> 'array' or jsonb_array_length(p -> 'service_ids') = 0
     or exists (select 1 from jsonb_array_elements_text(p -> 'service_ids') x
                where not exists (select 1 from services s where s.id = x::uuid and s.business_id = v_business
                                  and s.status = 'active'))) then
    raise exception 'invalid_items' using errcode = '22023';
  end if;
  if not public.prepaid_branches_ok(v_business, v_all, p -> 'branch_ids') then
    raise exception 'branches_required' using errcode = '22023';
  end if;
  if v_id is not null then
    if not exists (select 1 from memberships where id = v_id and business_id = v_business and status = 'active') then
      raise exception 'not_found' using errcode = 'P0002';
    end if;
    v_before := public.membership_json(v_id);
    update memberships set name = v_name, monthly_price_minor = (p ->> 'monthly_price_minor')::bigint,
      benefit = v_benefit,
      visits_per_month = case when v_benefit = 'visits' then (p ->> 'visits_per_month')::int end,
      value_per_visit_minor = case when v_benefit = 'unlimited' then (p ->> 'value_per_visit_minor')::bigint end,
      percent_bps = case when v_benefit = 'percent_off' then (p ->> 'percent_bps')::int end,
      all_services = v_every, grace_days = coalesce((p ->> 'grace_days')::int, 3),
      carry_over = v_benefit = 'visits' and coalesce((p ->> 'carry_over')::boolean, false),
      all_branches = v_all, terms = v_terms, daily_limit = v_daily, joining_fee_minor = v_fee, min_months = v_min,
      max_pause_days = v_pause, updated_at = now()
    where id = v_id;
    delete from membership_services where membership_id = v_id;
    delete from membership_branches where membership_id = v_id;
  else
    insert into memberships (business_id, name, monthly_price_minor, benefit, visits_per_month, value_per_visit_minor,
                             percent_bps, all_services, grace_days, carry_over, all_branches, terms, daily_limit,
                             joining_fee_minor, min_months, max_pause_days, created_by)
    values (v_business, v_name, (p ->> 'monthly_price_minor')::bigint, v_benefit,
            case when v_benefit = 'visits' then (p ->> 'visits_per_month')::int end,
            case when v_benefit = 'unlimited' then (p ->> 'value_per_visit_minor')::bigint end,
            case when v_benefit = 'percent_off' then (p ->> 'percent_bps')::int end,
            v_every, coalesce((p ->> 'grace_days')::int, 3),
            v_benefit = 'visits' and coalesce((p ->> 'carry_over')::boolean, false), v_all, v_terms, v_daily, v_fee,
            v_min, v_pause, m.id)
    returning id into v_id;
  end if;
  if not v_every then
    insert into membership_services (membership_id, service_id)
    select distinct v_id, x::uuid from jsonb_array_elements_text(p -> 'service_ids') x;
  end if;
  if not v_all then
    insert into membership_branches (membership_id, branch_id)
    select distinct v_id, x::uuid from jsonb_array_elements_text(p -> 'branch_ids') x;
  end if;
  perform public.write_audit(v_business, null, m.id, case when v_before is null then 'create' else 'update' end,
    'membership', v_id, case when v_before is null then 'Created membership ' else 'Edited membership ' end || v_name,
    v_before, public.membership_json(v_id));
  return v_id;
end;
$$;

-- D. Points in the salon's own numbers -----------------------------------------------------------------------------
alter table public.loyalty_settings
  add column points_earn int check (points_earn between 1 and 1000000),
  add column points_earn_minor bigint check (points_earn_minor between 1 and 1000000000000);
-- The same rule as before, in whole numbers: 1 point per AED 1 becomes 1 for every 100 fils; 0.5 per AED 1 becomes
-- 1 for every 200 fils.
update public.loyalty_settings l set points_earn = (x.e / x.g)::int, points_earn_minor = x.u / x.g
from (select s.business_id, round(s.points_per_unit * 1000)::bigint as e,
             (1000 * power(10, public.currency_decimals(b.currency)))::bigint as u,
             gcd(round(s.points_per_unit * 1000)::bigint, (1000 * power(10, public.currency_decimals(b.currency)))::bigint) as g
      from public.loyalty_settings s join public.businesses b on b.id = s.business_id) x
where x.business_id = l.business_id;
alter table public.loyalty_settings
  alter column points_earn set default 1, alter column points_earn set not null,
  alter column points_earn_minor set default 100, alter column points_earn_minor set not null;

-- Loyalty settings, as in migration 166, with the points rule as {points_earn, points_earn_minor} (whole numbers; "Earn
-- 200 points for every QAR 200"). An older screen's points_per_unit is still taken. points_per_unit follows the rule
-- (rounded to 3 places) for anything that reads it; the sale uses the rule itself (migration 174).
create or replace function public.save_loyalty(p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_business uuid := (p ->> 'business_id')::uuid;
  m members := public.require_can_business(v_business, 'managePrepaid');
  v_all boolean := coalesce((p ->> 'all_branches')::boolean, true);
  v_stamps boolean := coalesce((p ->> 'stamps_on')::boolean, false);
  v_before jsonb;
  v_scale numeric := power(10, public.currency_decimals((select currency from businesses where id = v_business)));
  v_earn bigint;
  v_earn_minor bigint;
  v_g bigint;
begin
  if v_stamps and (jsonb_typeof(p -> 'stamp_service_ids') <> 'array' or jsonb_array_length(p -> 'stamp_service_ids') = 0
     or exists (select 1 from jsonb_array_elements_text(p -> 'stamp_service_ids') x
                where not exists (select 1 from services s where s.id = x::uuid and s.business_id = v_business))) then
    raise exception 'invalid_items' using errcode = '22023';
  end if;
  if not public.prepaid_branches_ok(v_business, v_all, p -> 'branch_ids') then
    raise exception 'branches_required' using errcode = '22023';
  end if;
  if p ? 'points_earn' or p ? 'points_earn_minor' then
    if coalesce(p ->> 'points_earn', '') !~ '^[0-9]{1,7}$' or coalesce(p ->> 'points_earn_minor', '') !~ '^[0-9]{1,13}$' then
      raise exception 'invalid_rule' using errcode = '22023';
    end if;
    v_earn := (p ->> 'points_earn')::bigint;
    v_earn_minor := (p ->> 'points_earn_minor')::bigint;
  else
    -- An older screen: points per 1 of the currency, as whole numbers.
    v_earn := round(coalesce((p ->> 'points_per_unit')::numeric, 1) * 1000)::bigint;
    v_earn_minor := (1000 * v_scale)::bigint;
    v_g := gcd(v_earn, v_earn_minor);
    if v_g > 0 then
      v_earn := v_earn / v_g;
      v_earn_minor := v_earn_minor / v_g;
    end if;
  end if;
  -- At most 1,000 points for each 1 of the currency (as before).
  if v_earn not between 1 and 1000000 or v_earn_minor not between 1 and 1000000000000
     or v_earn * v_scale > 1000 * v_earn_minor then
    raise exception 'invalid_rule' using errcode = '22023';
  end if;
  select to_jsonb(l) - 'updated_at' - 'updated_by' into v_before from loyalty_settings l where business_id = v_business;
  insert into loyalty_settings as l (business_id, stamps_on, stamps_needed, stamp_reward, stamp_reward_bps,
    stamp_expiry_months, points_on, points_per_unit, points_earn, points_earn_minor, points_reward_points,
    points_reward_minor, points_min, points_expiry_months, free_reward_commission, all_branches, updated_by, updated_at)
  values (v_business, v_stamps, coalesce((p ->> 'stamps_needed')::int, 10),
    coalesce(nullif(p ->> 'stamp_reward', ''), 'free_service'),
    case when p ->> 'stamp_reward' = 'percent_off' then (p ->> 'stamp_reward_bps')::int end,
    coalesce((p ->> 'stamp_expiry_months')::int, 12), coalesce((p ->> 'points_on')::boolean, false),
    greatest(0.001, least(1000, round(v_earn * v_scale / v_earn_minor, 3))), v_earn, v_earn_minor,
    coalesce((p ->> 'points_reward_points')::int, 100),
    coalesce((p ->> 'points_reward_minor')::bigint, 1000), coalesce((p ->> 'points_min')::int, 100),
    coalesce((p ->> 'points_expiry_months')::int, 12), coalesce(nullif(p ->> 'free_reward_commission', ''), 'none'),
    v_all, m.id, now())
  on conflict (business_id) do update set stamps_on = excluded.stamps_on, stamps_needed = excluded.stamps_needed,
    stamp_reward = excluded.stamp_reward, stamp_reward_bps = excluded.stamp_reward_bps,
    stamp_expiry_months = excluded.stamp_expiry_months, points_on = excluded.points_on,
    points_per_unit = excluded.points_per_unit, points_earn = excluded.points_earn,
    points_earn_minor = excluded.points_earn_minor, points_reward_points = excluded.points_reward_points,
    points_reward_minor = excluded.points_reward_minor, points_min = excluded.points_min,
    points_expiry_months = excluded.points_expiry_months, free_reward_commission = excluded.free_reward_commission,
    all_branches = excluded.all_branches, updated_by = excluded.updated_by, updated_at = now();
  delete from loyalty_services where business_id = v_business;
  delete from loyalty_branches where business_id = v_business;
  if v_stamps then
    insert into loyalty_services (business_id, service_id)
    select distinct v_business, x::uuid from jsonb_array_elements_text(p -> 'stamp_service_ids') x;
  end if;
  if not v_all then
    insert into loyalty_branches (business_id, branch_id)
    select distinct v_business, x::uuid from jsonb_array_elements_text(p -> 'branch_ids') x;
  end if;
  perform public.write_audit(v_business, null, m.id, 'update', 'loyalty', v_business, 'Edited loyalty settings',
    v_before, (select to_jsonb(l) - 'updated_at' - 'updated_by' from loyalty_settings l where business_id = v_business));
end;
$$;

-- F. Services ------------------------------------------------------------------------------------------------------
-- When the salon has looked at its services: a service changed, added or deleted, or Got It on the starter note. Salons
-- that exist today are not asked again (the column's default fills them once, then new salons start empty).
alter table public.businesses add column services_checked_at timestamptz default now();
alter table public.businesses alter column services_checked_at drop default;

-- Save a service, as in migration 5, plus "Earns Stamps" (earns_stamps, when given: the Loyalty page's list) and the
-- services check.
create or replace function public.save_service(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_business uuid := (p ->> 'business_id')::uuid;
  v_member uuid;
  v_id uuid := nullif(p ->> 'id', '')::uuid;
  v_item uuid;
  r jsonb;
  v_branch uuid;
begin
  if not public.has_role(v_business, array['owner']::member_role[]) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  v_member := public.current_member_id(v_business);
  if not exists (select 1 from service_categories where id = (p ->> 'category_id')::uuid and business_id = v_business) then
    raise exception 'category_required' using errcode = '22023';
  end if;
  if coalesce((p ->> 'price_minor')::bigint, -1) < 0 then
    raise exception 'invalid_amount' using errcode = '22023';
  end if;

  if v_id is null then
    insert into services (business_id, category_id, name, price_minor, duration_min, buffer_min,
                          requires_room, requires_patch_test)
    values (v_business, (p ->> 'category_id')::uuid, btrim(p ->> 'name'), (p ->> 'price_minor')::bigint,
            (p ->> 'duration_min')::int, coalesce((p ->> 'buffer_min')::int, 0),
            coalesce((p ->> 'requires_room')::boolean, false), coalesce((p ->> 'requires_patch_test')::boolean, false))
    returning id into v_id;
  else
    if not exists (select 1 from services where id = v_id and business_id = v_business) then
      raise exception 'not_found' using errcode = 'P0002';
    end if;
    update services set
      category_id = (p ->> 'category_id')::uuid,
      name = btrim(p ->> 'name'),
      price_minor = (p ->> 'price_minor')::bigint,
      duration_min = (p ->> 'duration_min')::int,
      buffer_min = coalesce((p ->> 'buffer_min')::int, 0),
      requires_room = coalesce((p ->> 'requires_room')::boolean, false),
      requires_patch_test = coalesce((p ->> 'requires_patch_test')::boolean, false),
      status = coalesce(nullif(p ->> 'status', ''), status)
    where id = v_id;
  end if;

  if p ? 'recipe' then
    delete from service_recipe_items where service_id = v_id;
    for r in select * from jsonb_array_elements(p -> 'recipe') loop
      v_item := nullif(r ->> 'item_id', '')::uuid;
      if v_item is null then
        select id into v_item from inventory_items
        where business_id = v_business and lower(name) = lower(btrim(r ->> 'item_name'));
        if v_item is null then
          insert into inventory_items (business_id, name, kind, unit)
          values (v_business, btrim(r ->> 'item_name'), 'consumable', coalesce(nullif(r ->> 'unit', ''), 'pcs'))
          returning id into v_item;
          for v_branch in select id from branches where business_id = v_business loop
            insert into stock_levels (item_id, branch_id, qty) values (v_item, v_branch, 0) on conflict do nothing;
          end loop;
        end if;
      elsif not exists (select 1 from inventory_items where id = v_item and business_id = v_business) then
        raise exception 'not_found' using errcode = 'P0002';
      end if;
      insert into service_recipe_items (service_id, item_id, qty) values (v_id, v_item, (r ->> 'qty')::numeric)
      on conflict (service_id, item_id) do update set qty = service_recipe_items.qty + excluded.qty;
    end loop;
  end if;

  -- Earns Stamps: the same list the Loyalty page edits.
  if p ? 'earns_stamps' then
    if coalesce((p ->> 'earns_stamps')::boolean, false) then
      insert into loyalty_services (service_id, business_id) values (v_id, v_business) on conflict do nothing;
    else
      delete from loyalty_services where service_id = v_id;
    end if;
  end if;
  update businesses set services_checked_at = now() where id = v_business and services_checked_at is null;

  perform public.write_audit(v_business, null, v_member,
    case when p ? 'id' then 'update' else 'create' end, 'service', v_id, 'Saved service ' || btrim(p ->> 'name'));
  return v_id;
end;
$$;

-- Delete a service never used (choice 6): no sale, booking, package, membership (sold or on sale) or recipe has it.
-- Otherwise it can only be archived, so old receipts and reports stay right.
create function public.delete_service(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  sv services;
  m members;
begin
  select * into sv from services where id = p_id;
  if sv.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  m := public.require_can_business(sv.business_id, 'manageServices');
  if exists (select 1 from sale_lines where service_id = p_id)
     or exists (select 1 from appointment_services where service_id = p_id)
     or exists (select 1 from package_items where service_id = p_id)
     or exists (select 1 from customer_package_items where service_id = p_id)
     or exists (select 1 from membership_services where service_id = p_id)
     or exists (select 1 from customer_memberships where business_id = sv.business_id and p_id = any (service_ids))
     or exists (select 1 from service_recipe_items where service_id = p_id) then
    raise exception 'service_in_use' using errcode = '22023';
  end if;
  begin
    delete from services where id = p_id;
  exception when foreign_key_violation then
    raise exception 'service_in_use' using errcode = '22023';
  end;
  update businesses set services_checked_at = now() where id = sv.business_id and services_checked_at is null;
  perform public.write_audit(sv.business_id, null, m.id, 'delete', 'service', p_id, 'Deleted service ' || sv.name,
    to_jsonb(sv), null);
end;
$$;

-- Got It on the starter-services note.
create function public.mark_services_checked(p_business uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  m members := public.require_can_business(p_business, 'manageServices');
begin
  update businesses set services_checked_at = now() where id = p_business and services_checked_at is null;
end;
$$;

revoke execute on function public.sell_again_package(uuid), public.sell_again_membership(uuid),
  public.prepaid_counts(uuid), public.delete_service(uuid), public.mark_services_checked(uuid) from public, anon;
grant execute on function public.sell_again_package(uuid), public.sell_again_membership(uuid),
  public.prepaid_counts(uuid), public.delete_service(uuid), public.mark_services_checked(uuid) to authenticated;

-- H 30. The Member badge -------------------------------------------------------------------------------------------
-- For the customers on a screen (lists, search, queue, calendar, checkout): [{customer_id, membership_id, name, state,
-- held_until}], one membership each (a running one first). state: active, due_soon (due within 7 days), grace,
-- paused (unpaid after its grace days) or held (a pause: "Paused Until …").
create function public.customer_member_status(p_branch uuid, p_ids uuid[]) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  m members := public.require_can(p_branch, 'viewCustomers');
  v_today date := public.branch_today(p_branch);
begin
  return coalesce((
    select jsonb_agg(x.j)
    from (select distinct on (cm.customer_id) jsonb_build_object('customer_id', cm.customer_id,
                   'membership_id', cm.id, 'name', cm.name,
                   'state', case when st.state = 'active' and cm.status = 'active'
                                      and cm.paid_until between v_today and v_today + 7 then 'due_soon'
                                 else st.state end,
                   'held_until', public.membership_held_until(cm.id, v_today)) as j
          from customer_memberships cm, lateral public.membership_state(cm.id, v_today) st
          where cm.business_id = m.business_id and cm.customer_id = any (p_ids) and st.state <> 'cancelled'
          order by cm.customer_id,
                   case st.state when 'active' then 0 when 'held' then 1 when 'grace' then 2 else 3 end,
                   cm.created_at desc) x), '[]'::jsonb);
end;
$$;
revoke execute on function public.customer_member_status(uuid, uuid[]) from public, anon;
grant execute on function public.customer_member_status(uuid, uuid[]) to authenticated;

-- A customer's gift cards with money left.
create function public.customer_gift_balance(p_customer uuid) returns bigint
language sql stable security definer set search_path = public as $$
  select coalesce(sum(balance_minor), 0)::bigint from gift_cards where customer_id = p_customer and status = 'active'
$$;
revoke execute on function public.customer_gift_balance(uuid) from public, anon, authenticated;

-- What a customer can use at a branch today, as in migration 167, plus: a membership's pause, its visits a day and the
-- visits used today (checkout says why it can't be used); the points rule in whole numbers.
create or replace function public.customer_benefits(p_branch uuid, p_customer uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  m members := public.require_can(p_branch, 'sell');
  c customers;
  s loyalty_settings;
  v_today date := public.branch_today(p_branch);
  lb record;
  v_loyal boolean;
begin
  select * into c from customers where id = public.customer_now(m.business_id, p_customer);
  if c.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  select * into s from loyalty_settings where business_id = m.business_id;
  v_loyal := s.business_id is not null and (s.stamps_on or s.points_on)
             and (s.all_branches or exists (select 1 from loyalty_branches where business_id = s.business_id
                                            and branch_id = p_branch));
  select * into lb from public.loyalty_balance(c.id, v_today);
  return jsonb_build_object(
    'customer_id', c.id,
    'phone', c.phone,
    'packages', coalesce((
      select jsonb_agg(jsonb_build_object('id', k.id, 'name', k.name, 'valid_until', k.valid_until,
        'holder_id', k.customer_id, 'holder_name', h.name, 'shared', k.customer_id <> c.id,
        'items', (select jsonb_agg(jsonb_build_object('id', i.id, 'service_id', i.service_id, 'name', i.name,
                                                      'sessions', i.sessions,
                                                      'left', i.sessions - i.used - i.refunded - i.expired)
                                   order by i.name)
                  from customer_package_items i where i.customer_package_id = k.id))
        order by k.valid_until nulls last, k.created_at)
      from customer_packages k join customers h on h.id = k.customer_id
      where k.business_id = m.business_id and k.status = 'active'
        and (k.valid_until is null or k.valid_until >= v_today)
        and public.prepaid_at_branch(k.all_branches, k.branch_ids, p_branch)
        and (k.customer_id = c.id or (k.shareable and exists (select 1 from customer_package_users u
                                                              where u.customer_package_id = k.id
                                                                and u.customer_id = c.id)))), '[]'),
    'memberships', coalesce((
      select jsonb_agg(jsonb_build_object('id', cm.id, 'name', cm.name, 'benefit', cm.benefit, 'state', st.state,
        'due_on', cm.paid_until, 'visits_per_month', cm.visits_per_month, 'visits_left', st.visits_left,
        'percent_bps', cm.percent_bps, 'all_services', cm.all_services, 'service_ids', to_jsonb(cm.service_ids),
        'monthly_price_minor', cm.monthly_price_minor,
        'held_until', public.membership_held_until(cm.id, v_today),
        'daily_limit', cm.daily_limit,
        'visits_today', (select count(*) from sale_lines sl join sales sa on sa.id = sl.sale_id
                         where sl.customer_membership_id = cm.id and sl.kind = 'membership_use'
                           and sl.returned_on is null and sa.business_date = v_today),
        'usable', st.state in ('active', 'grace') and public.prepaid_at_branch(cm.all_branches, cm.branch_ids, p_branch))
        order by cm.created_at)
      from customer_memberships cm, lateral public.membership_state(cm.id, v_today) st
      where cm.customer_id = c.id and cm.business_id = m.business_id
        and (cm.status = 'active' or st.state <> 'cancelled')), '[]'),
    'loyalty', case when not v_loyal then null else jsonb_build_object(
      'stamps_on', s.stamps_on, 'stamps', lb.stamps, 'stamps_needed', s.stamps_needed,
      'stamp_reward', s.stamp_reward, 'stamp_reward_bps', s.stamp_reward_bps,
      'reward_ready', s.stamps_on and lb.stamps >= s.stamps_needed,
      'stamp_service_ids', (select coalesce(jsonb_agg(service_id), '[]') from loyalty_services
                            where business_id = s.business_id),
      'next_stamp_expiry', lb.next_stamp_expiry,
      'points_on', s.points_on, 'points', lb.points, 'points_min', s.points_min,
      'points_reward_points', s.points_reward_points, 'points_reward_minor', s.points_reward_minor,
      'points_per_unit', s.points_per_unit, 'points_earn', s.points_earn, 'points_earn_minor', s.points_earn_minor,
      'points_ready', s.points_on and lb.points >= greatest(s.points_min, s.points_reward_points)) end);
end;
$$;

-- The customer page, as in migration 167, plus her number and gift card balance, and for each membership (H 32): its
-- rules, pause, where and by whom it was sold, its notes and the months paid with their sales.
create or replace function public.customer_balances(p_branch uuid, p_customer uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  m members := public.require_can(p_branch, 'viewCustomers');
  c customers;
  s loyalty_settings;
  v_today date := public.branch_today(p_branch);
  lb record;
begin
  select * into c from customers where id = public.customer_now(m.business_id, p_customer);
  if c.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  select * into s from loyalty_settings where business_id = m.business_id;
  select * into lb from public.loyalty_balance(c.id, v_today);
  return jsonb_build_object(
    'number', c.number,
    'gift_card_minor', public.customer_gift_balance(c.id),
    'packages', coalesce((
      select jsonb_agg(jsonb_build_object('id', k.id, 'name', k.name, 'status',
          case when k.status = 'active' and k.valid_until < v_today then 'expired' else k.status end,
        'starts_on', k.starts_on, 'valid_until', k.valid_until, 'paid_minor', k.paid_minor, 'sale_id', k.sale_id,
        'holder_id', k.customer_id, 'holder_name', h.name, 'shareable', k.shareable,
        'ends_soon', k.status = 'active' and k.valid_until between v_today and v_today + 14,
        'users', (select coalesce(jsonb_agg(jsonb_build_object('id', u.customer_id, 'name', uc.name) order by uc.name), '[]')
                  from customer_package_users u join customers uc on uc.id = u.customer_id
                  where u.customer_package_id = k.id),
        'items', (select jsonb_agg(jsonb_build_object('id', i.id, 'name', i.name, 'sessions', i.sessions,
                                                      'used', i.used, 'refunded', i.refunded, 'expired', i.expired,
                                                      'left', i.sessions - i.used - i.refunded - i.expired,
                                                      -- what was paid for this service's sessions, tax included: the
                                                      -- refund of unused ones is shown before it is confirmed
                                                      'paid_minor', i.value_minor + i.tax_minor)
                                   order by i.name)
                  from customer_package_items i where i.customer_package_id = k.id))
        order by (k.status = 'active') desc, k.created_at desc)
      from customer_packages k join customers h on h.id = k.customer_id
      where k.business_id = m.business_id
        and (k.customer_id = c.id or exists (select 1 from customer_package_users u
                                             where u.customer_package_id = k.id and u.customer_id = c.id))), '[]'),
    'memberships', coalesce((
      select jsonb_agg(jsonb_build_object('id', cm.id, 'name', cm.name, 'benefit', cm.benefit, 'state', st.state,
        'status', cm.status, 'starts_on', cm.starts_on, 'due_on', cm.paid_until, 'grace_days', cm.grace_days,
        'visits_per_month', cm.visits_per_month, 'visits_left', st.visits_left, 'percent_bps', cm.percent_bps,
        'monthly_price_minor', cm.monthly_price_minor, 'cancelled_on', cm.cancelled_on,
        'due_soon', cm.status = 'active' and cm.paid_until between v_today and v_today + 7,
        -- "Refund This Month" gives back this month's payment, tax included (cancel_membership): shown before it is
        -- confirmed, and the amount a PIN approval covers
        'month_refund_minor', (select pr.value_minor + pr.tax_minor from membership_periods pr
                               where pr.customer_membership_id = cm.id and not pr.refunded
                                 and pr.starts_on <= v_today and v_today < pr.ends_on),
        'terms', cm.terms, 'notes', cm.notes, 'daily_limit', cm.daily_limit, 'joining_fee_minor', cm.joining_fee_minor,
        'min_months', cm.min_months,
        'months_paid', (select count(*) from membership_periods pr where pr.customer_membership_id = cm.id
                        and not pr.refunded),
        'max_pause_days', cm.max_pause_days,
        'pause_days_left', case when cm.max_pause_days is not null then cm.max_pause_days
                                - public.membership_pause_days(cm.id, extract(year from v_today)::int) end,
        'held_until', public.membership_held_until(cm.id, v_today),
        'branch_name', (select name from branches where id = cm.branch_id),
        'sold_by', (select coalesce(e.full_name, mb.display_name)
                    from membership_periods pr join sales sa on sa.id = pr.sale_id
                    left join employees e on e.id = sa.employee_id left join members mb on mb.id = sa.created_by
                    where pr.customer_membership_id = cm.id order by pr.starts_on, pr.id limit 1),
        'periods', (select coalesce(jsonb_agg(jsonb_build_object('id', pr.id, 'starts_on', pr.starts_on,
                                                                 'ends_on', pr.ends_on, 'paid_minor', pr.paid_minor,
                                                                 'refunded', pr.refunded, 'sale_id', pr.sale_id,
                                                                 'receipt_no', sa.receipt_no)
                                              order by pr.starts_on desc, pr.id), '[]')
                    from membership_periods pr join sales sa on sa.id = pr.sale_id
                    where pr.customer_membership_id = cm.id))
        order by (cm.status = 'active') desc, cm.created_at desc)
      from customer_memberships cm, lateral public.membership_state(cm.id, v_today) st
      where cm.customer_id = c.id and cm.business_id = m.business_id), '[]'),
    'loyalty', case when s.business_id is null or not (s.stamps_on or s.points_on) then null else jsonb_build_object(
      'stamps_on', s.stamps_on, 'stamps', lb.stamps, 'stamps_needed', s.stamps_needed,
      'next_stamp_expiry', lb.next_stamp_expiry, 'points_on', s.points_on, 'points', lb.points,
      'points_reward_points', s.points_reward_points, 'points_reward_minor', s.points_reward_minor,
      'history', (select coalesce(jsonb_agg(jsonb_build_object('kind', e.kind, 'delta', e.delta, 'reason', e.reason,
                                                               'date', e.business_date, 'note', e.note)
                                            order by e.created_at desc), '[]')
                  from (select * from loyalty_entries where customer_id = c.id order by created_at desc limit 30) e))
    end);
end;
$$;

-- H 29. The card, for whoever holds its link (no sign-in) ---------------------------------------------------------
-- Null for an unknown link; {gone: true} for a link replaced by "New Card Link". Otherwise what the card shows, always
-- up to date, in the salon's receipt language: the salon (name and logo of the branch she joined at, or her last
-- visit's, or the first), the customer and her number, her membership (a running one first) with its state, visits
-- left this month, next payment and terms, the stamp card and points when the salon has them, and her gift card
-- balance. kind: membership, or loyalty when she has no membership.
create function public.public_card(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  k customer_cards;
  c customers;
  bu businesses;
  b branches;
  s loyalty_settings;
  cm customer_memberships;
  v_state text;
  v_left int;
  lb record;
  v_today date;
  v_loyal boolean;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{24}$' then
    return null;
  end if;
  select * into k from customer_cards where token = p_token;
  if k.id is null then
    return null;
  end if;
  if k.replaced_at is not null then
    return jsonb_build_object('gone', true);
  end if;
  select * into c from customers where id = public.customer_now(k.business_id, k.customer_id);
  if c.id is null then
    return jsonb_build_object('gone', true);
  end if;
  select * into bu from businesses where id = c.business_id;
  v_today := public.business_today(bu.id);
  select x.* into cm from customer_memberships x, lateral public.membership_state(x.id, v_today) y
  where x.customer_id = c.id and y.state <> 'cancelled'
  order by case y.state when 'active' then 0 when 'held' then 1 when 'grace' then 2 else 3 end, x.created_at desc
  limit 1;
  select * into b from branches where id = coalesce(cm.branch_id,
    (select branch_id from sales where customer_id = c.id order by created_at desc limit 1),
    (select id from branches where business_id = bu.id order by created_at, id limit 1));
  select * into s from loyalty_settings where business_id = bu.id;
  v_loyal := s.business_id is not null and (s.stamps_on or s.points_on);
  select * into lb from public.loyalty_balance(c.id, v_today);
  -- (Plain values, not a record: the card of a customer without a membership reads them too, as null.)
  if cm.id is not null then
    select y.state, y.visits_left into v_state, v_left from public.membership_state(cm.id, v_today) y;
  end if;
  return jsonb_strip_nulls(jsonb_build_object(
    'kind', case when cm.id is not null then 'membership' else 'loyalty' end,
    'salon', jsonb_build_object('name', bu.name, 'branch_name', b.name, 'logo_path', b.logo_path, 'phone', b.phone),
    'language', b.receipt_language,
    'currency', bu.currency, 'decimals', public.currency_decimals(bu.currency),
    'number_format', (select number_format from tax_country_profiles where country_code = bu.country_code),
    'today', v_today,
    'customer', jsonb_build_object('name', c.name, 'number', c.number),
    'membership', case when cm.id is not null then jsonb_build_object(
      'name', cm.name, 'benefit', cm.benefit, 'starts_on', cm.starts_on,
      'state', case when v_state = 'active' and cm.status = 'active' and cm.paid_until between v_today and v_today + 7
                    then 'due_soon' else v_state end,
      'held_until', public.membership_held_until(cm.id, v_today),
      'visits_per_month', cm.visits_per_month, 'visits_left', v_left, 'percent_bps', cm.percent_bps,
      'due_on', case when cm.status = 'active' then cm.paid_until end,
      'cancelled', cm.status = 'cancelled',
      'terms', cm.terms) end,
    'stamps', case when v_loyal and s.stamps_on then jsonb_build_object('have', lb.stamps, 'needed', s.stamps_needed,
                     'reward', s.stamp_reward, 'reward_bps', s.stamp_reward_bps) end,
    'points', case when v_loyal and s.points_on then jsonb_build_object('have', lb.points,
                     'reward_points', s.points_reward_points, 'reward_minor', s.points_reward_minor) end,
    'gift_card_minor', nullif(public.customer_gift_balance(c.id), 0)));
end;
$$;
revoke execute on function public.public_card(text) from public;
grant execute on function public.public_card(text) to anon, authenticated;

-- Release 3.1 (Arafath's brief of 20 Dec 2026, parts E and H; choices 4 and 9 agreed the same day): the sale and the
-- refund. create_sale and refund_sale are migration 168's, with only these changes:
-- * A new membership's joining fee (H 31, choice 4): charged once with its first month on a line of its own, taxed like
--   the month (on the membership's services), no commission, income when paid, and it earns points.
-- * A package or a new membership is sold only to a customer with a phone (H 28).
-- * A paused membership (pause_membership, migration 173) can't be used: "membership_held". An Unlimited membership's
--   visits a day, when the plan has a limit: "daily_limit".
-- * Points earned with the salon's whole-number rule (points_earn for every points_earn_minor, migration 173): the same
--   points as before for the rule the salon has today.
-- * Give Back Points Used (choice 9): a refund can give back the points used on the sale, in proportion to the money
--   refunded, rounded down; once per sale, default off, in the activity log.
-- * The receipt: each membership's terms, and the customer's number on the shared receipt.

alter table public.loyalty_entries drop constraint loyalty_entries_reason_check;
alter table public.loyalty_entries add constraint loyalty_entries_reason_check
  check (reason in ('earned', 'used', 'added', 'taken', 'expired', 'refunded', 'given_back'));

create or replace function public.create_sale(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $$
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
  if m.role = 'staff' and not coalesce((b.settings ->> 'staff_can_sell')::boolean, false) then
    raise exception 'not_allowed' using errcode = '42501';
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
    value bigint, from_line int
  ) on commit drop;

  for l in select * from jsonb_array_elements(coalesce(p -> 'lines', '[]')) loop
    v_idx := v_idx + 1;
    v_kind := coalesce(nullif(l ->> 'kind', ''), 'service');
    v_qty := coalesce((l ->> 'qty')::numeric, 1);
    if v_qty <= 0 then
      raise exception 'invalid_qty' using errcode = '22023';
    end if;
    if v_kind = 'service' then
      select * into v_service from services
      where id = (l ->> 'service_id')::uuid and business_id = b.business_id and status = 'active';
      if v_service.id is null then
        raise exception 'service_unavailable' using errcode = '22023';
      end if;
      v_name := v_service.name;
      v_catalog := v_service.price_minor;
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
                        case when b.mode in ('ladies', 'wellness') then 'other_service' else 'hair_service' end);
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
      -- The two reasons the front desk can act on, each its own message (Arafath, 17 Dec).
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
                            else coalesce(nullif(l ->> 'employee_id', '')::uuid, v_default_employee) end;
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
                             from_line, own_discount, benefit)
    values (v_idx, v_kind::sale_line_kind, v_service.id, v_item.id, v_name, v_qty, v_price, round(v_price * v_qty)::bigint,
            v_line_employee, v_cat, v_gst, v_code, v_catalog,
            case when v_kind = 'package' then v_pkg.id end,
            case when v_kind = 'membership' then v_ms.id end,
            case when v_kind = 'package_use' and v_from is null then ci.id end,
            case when v_kind in ('membership', 'membership_use') then cm.id when v_off_id is not null then v_off_id end,
            case when v_kind = 'package_use' then v_from end,
            case when v_off_id is not null then round(v_price * v_qty * cm.percent_bps / 10000.0)::bigint else 0 end,
            case when v_off_id is not null then 'membership_off' end);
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
  -- % off), so a line discount never lets a bigger typed discount through without the PIN (Arafath, 17 Dec).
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
  if v_tip_employee is not null and not exists (select 1 from employees where id = v_tip_employee and branch_id = v_branch) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;

  -- The tax (brief B3, tax_compute): the discount spread over the lines by amount, then each tax of the country,
  -- region and date on the lines it applies to, rounded once per receipt; added on top or contained in the prices. Added
  -- tax becomes part of each line's net, as before, so totals, the journal, commission (on net less tax) and refunds
  -- work the same way for both.
  -- Release 3: a package or a membership is taxed on parts, its price split over its services by their normal prices
  -- (× sessions for a package), the parts adding up exactly to it with the rounding on the last part (Arafath,
  -- 17 Dec 2026), each in its service's tax category. Other lines are one part each, with their own discount (reward,
  -- points, membership % off); the sale's discount is then spread over all of them by amount.
  drop table if exists _tax_parts;
  create temp table _tax_parts (
    pidx int, idx int, service_id uuid, sessions int, gross bigint, discount bigint, cat text, gst numeric,
    net bigint, tax bigint
  ) on commit drop;
  v_k := 0;
  for pl in select * from _sale_lines order by idx loop
    if pl.kind in ('package', 'membership', 'joining_fee') then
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
        v_cat_list := array[case when b.mode in ('ladies', 'wellness') then 'other_service' else 'hair_service' end];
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
    (select jsonb_agg(jsonb_build_object('gross', gross, 'discount', discount, 'category', cat, 'gst_rate', gst)
                      order by pidx) from _tax_parts),
    v_discount, v_tip);
  update _tax_parts xp set
    net = (v_tax #>> array['lines', (xp.pidx - 1)::text, 'net'])::bigint,
    tax = (v_tax #>> array['lines', (xp.pidx - 1)::text, 'tax'])::bigint
  where true;
  update _sale_lines sl set
    discount = x.disc, net = x.net, vat = x.tax, tax_codes = coalesce(x.codes, '[]'),
    cat = case when sl.kind in ('package', 'membership', 'joining_fee') then x.main_cat else sl.cat end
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
    where business_id = b.business_id and code = upper(btrim(p #>> '{gift_card,code}')) for update;
    if v_card.id is null or v_card.status <> 'active' then
      raise exception 'gift_card_not_found' using errcode = 'P0002';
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
                     employee_id, subtotal_minor, discount_minor, vat_minor, tip_minor, tip_employee_id,
                     total_minor, deposit_applied_minor, vat_mode, tax_rate_bps, tax_inclusive, tax2_name, tax2_rate_bps,
                     tax2_minor, note, client_ref,
                     created_by, receipt_no, tax_snapshot, cash_rounding_minor, gift_card_id, gift_card_minor)
  values (b.business_id, v_branch, v_number, v_today, v_customer.id,
          coalesce(v_customer.name, a.customer_name), a.id, v_default_employee, v_subtotal,
          -- Every discount on the receipt: the sale's and each line's own (rewards, points, membership % off).
          (v_tax ->> 'discount')::bigint, v_vat, v_tip,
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
                                   value_minor, starts_on, valid_until, shareable, all_branches, branch_ids, created_by)
    values (b.business_id, v_branch, v_pkg.id, v_customer.id, v_sale, pl.name, pl.net, pl.vat, pl.net - pl.vat, v_today,
            public.package_valid_until(v_today, v_pkg.valid_months), v_pkg.shareable, v_pkg.all_branches,
            array(select branch_id from package_branches where package_id = v_pkg.id), m.id)
    returning id into v_cp;
    insert into customer_package_items (customer_package_id, service_id, name, sessions, value_minor, tax_minor, tax_codes)
    select v_cp, tp2.service_id, sv.name, tp2.sessions, tp2.net - tp2.tax, tp2.tax,
           coalesce(v_tax #> array['lines', (tp2.pidx - 1)::text, 'codes'], '[]')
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
        min_months, max_pause_days)
      values (b.business_id, v_branch, v_ms.id, v_customer.id, v_ms.name, v_ms.monthly_price_minor, v_ms.benefit,
        v_ms.visits_per_month, v_ms.value_per_visit_minor, v_ms.percent_bps, v_ms.all_services,
        array(select service_id from membership_services where membership_id = v_ms.id), v_ms.grace_days, v_ms.carry_over,
        v_ms.all_branches, array(select branch_id from membership_branches where membership_id = v_ms.id),
        v_anchor, v_today, v_today, m.id, v_ms.terms, v_ms.daily_limit, v_ms.joining_fee_minor, v_ms.min_months,
        v_ms.max_pause_days)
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

  -- Gift cards sold: one card per line.
  for gl in select idx, net, gift_code from _sale_lines where kind = 'gift_card' order by idx loop
    insert into gift_cards (business_id, branch_id, code, initial_minor, balance_minor, sale_id, customer_id, created_by)
    values (b.business_id, v_branch, gl.gift_code, gl.net, gl.net, v_sale, v_customer.id, m.id)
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

  insert into sale_lines (sale_id, kind, service_id, item_id, name_snapshot, qty, unit_price_minor, discount_minor,
                          net_minor, vat_minor, employee_id, commission_bps, commission_minor, tax_category, tax_codes,
                          item_code, gift_card_id, customer_package_id, customer_package_item_id, customer_membership_id,
                          membership_period_id, value_minor, benefit)
  select v_sale, kind, service_id, item_id, name, qty, unit_price, discount, net, vat, employee_id, commission_bps, commission,
         case when kind in ('package_use', 'membership_use') then null else cat end, tax_codes,
         case when coalesce(pr.item_codes, false) then item_code end, gift_card_id, customer_package_id,
         customer_package_item_id, customer_membership_id, membership_period_id, value, benefit
  from _sale_lines order by idx;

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

  select coalesce(jsonb_agg(jsonb_build_object('account', public.method_account((x ->> 'method')::payment_method),
                                               'debit', (x ->> 'amount_minor')::bigint)), '[]')
    into v_journal
  from jsonb_array_elements(coalesce(p -> 'payments', '[]')) x;
  select coalesce(sum(net - vat) filter (where kind = 'retail'), 0), coalesce(sum(net) filter (where kind = 'gift_card'), 0)
    into v_product, v_gift_sold from _sale_lines;
  v_journal := v_journal
    || jsonb_build_array(
         jsonb_build_object('account', 'deposits_held', 'debit', v_deposit),
         -- Paid with a gift card: out of "Gift cards sold". Gift cards sold: into it (not revenue until used).
         jsonb_build_object('account', 'gift_cards', 'debit', v_gift),
         -- Packages sold: into "Prepaid by customers" (not income until used). Sessions used: out of it, into income.
         jsonb_build_object('account', 'prepaid_customers', 'debit', v_used_value),
         jsonb_build_object('account', 'service_revenue',
                            'credit', v_net - v_vat - v_product - v_gift_sold - v_pkg_value + v_used_value),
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
    update customers set visit_count = visit_count + 1, last_visit_at = now() where id = v_customer.id;
  end if;
  if a.id is not null then
    update appointments set status = 'completed', completed_at = now(), sale_id = v_sale, updated_at = now(),
      started_at = coalesce(started_at, now()),
      deposit_status = case when v_deposit > 0 then 'applied' else deposit_status end
    where id = a.id;
  end if;

  -- Loyalty (Release 3): the reward and points used, then what this sale earns. Stamps: one per counted service paid
  -- for (not free, not a session or visit), noted on its line. A package or a membership paid for earns points only,
  -- no stamps (Arafath, 17 Dec: else a package would give a free reward up front). Points: on what was paid, tax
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
    if ls.stamps_on then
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
    if ls.points_on then
      v_points_earned := floor(greatest(v_net - v_gift_sold, 0)::numeric * ls.points_earn / ls.points_earn_minor)::int;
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
                      'due_on', x.paid_until, 'visits_left', st.visits_left, 'terms', x.terms) order by x.created_at)
                    from customer_memberships x, lateral public.membership_state(x.id, v_today) st
                    where x.id in (select customer_membership_id from _sale_lines where customer_membership_id is not null)),
    'stamps', case when v_loyal and ls.stamps_on then jsonb_build_object('have', v_bal.stamps, 'needed', ls.stamps_needed,
                     'earned', v_stamps_earned, 'used', case when v_reward_line is not null then ls.stamps_needed else 0 end) end,
    'points', case when v_loyal and ls.points_on then jsonb_build_object('have', v_bal.points, 'earned', v_points_earned,
                     'used', v_points_use, 'used_minor', v_points_minor) end));
  update sales set tax_snapshot = v_snapshot
    || case when v_benefits = '{}'::jsonb then '{}'::jsonb else jsonb_build_object('benefits', v_benefits) end
  where id = v_sale;

  perform public.write_audit(b.business_id, v_branch, m.id, 'create', 'sale', v_sale,
    'Saved sale ' || v_receipt_no || ' · ' || public.fmt_money(v_total, bu.currency));

  return jsonb_build_object('sale_id', v_sale, 'number', v_number, 'receipt_no', v_receipt_no, 'total_minor', v_total,
    'vat_minor', v_vat, 'deposit_applied_minor', v_deposit, 'gift_card_minor', v_gift, 'cash_rounding_minor', v_round,
    'due_minor', v_due + v_round, 'gift_cards', v_cards, 'mode', v_tax ->> 'mode', 'warnings', to_jsonb(v_warnings),
    'benefits', v_benefits, 'repeated', false);
end;
$$;

create or replace function public.refund_sale(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $$
declare
  v_tax2 bigint;
  s sales;
  m members;
  bu businesses;
  v_amount bigint := (p ->> 'amount_minor')::bigint;
  v_method payment_method := (p ->> 'method')::payment_method;
  v_key text := nullif(p ->> 'idempotency_key', '');
  v_existing refunds;
  v_parts bigint[];
  v_refund uuid;
  v_today date;
  v_product bigint;
  v_restock boolean := coalesce((p ->> 'restock')::boolean, false);
  v_back bigint := 0;
  r record;
  v_level numeric;
  v_recost bigint := 0;
  v_refund_tip boolean := coalesce((p ->> 'refund_tip')::boolean, false);
  v_rest bigint;      -- what is left of the sale without the tip
  v_tip_part bigint;  -- the tip in this refund: only what goes past the rest, and only when asked
  v_cap text;
  v_own boolean;
  b branches;
  v_snap jsonb;          -- the sale's frozen copy (null for sales from before it existed)
  v_tb bigint;           -- the sale's total before the tip
  v_tparts bigint[];
  v_rparts bigint[];
  v_svc bigint;
  v_gift_sold bigint;
  v_gift_part bigint := 0;
  v_taxes jsonb := '[]';
  t record;
  v_credit_no text;
  v_credit jsonb;
  v_pkg_sold bigint;     -- Release 3: packages sold on the sale (their value, in Prepaid by customers)
  v_ms_sold bigint;      -- memberships paid on the sale
  v_pkg_part bigint := 0;
  -- Release 3.1 (choice 9): Give Back Points Used.
  v_give boolean := coalesce((p ->> 'give_back_points')::boolean, false);
  v_used_pts int := 0;
  v_pts_customer uuid;
  v_given int := 0;
begin
  select * into s from sales where id = (p ->> 'sale_id')::uuid for update;
  if s.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  m := public.require_can(s.branch_id, 'refund');
  if v_key is not null then
    select * into v_existing from refunds where idempotency_key = v_key and business_id = m.business_id;
    if v_existing.id is not null then
      return jsonb_build_object('refund_id', v_existing.id, 'credit_note_no', v_existing.credit_note_no,
        'refunded_minor', s.refunded_minor,
        'status', s.status, 'repeated', true);
    end if;
  end if;
  if length(btrim(coalesce(p ->> 'reason', ''))) < 3 then
    raise exception 'reason_required' using errcode = '22023';
  end if;
  if v_amount is null or v_amount <= 0 or v_amount > s.total_minor - s.refunded_minor then
    raise exception 'invalid_amount' using errcode = '22023';
  end if;
  -- The tip is the stylist's (owner, 9 Nov 2026): a refund comes out of the services and products first, and out of the
  -- tip only past them, when the person refunding chose to refund the tip too.
  v_rest := s.total_minor - s.tip_minor
            - (s.refunded_minor - (select coalesce(sum(tip_minor), 0) from refunds where sale_id = s.id));
  v_tip_part := greatest(v_amount - v_rest, 0);
  if v_tip_part > 0 and not v_refund_tip then
    raise exception 'tip_not_refunded' using errcode = '22023';
  end if;
  if v_method is null or v_method = 'bank' then
    raise exception 'invalid_payment' using errcode = '22023';
  end if;
  if v_give then
    select coalesce(-sum(delta), 0)::int, (array_agg(customer_id))[1] into v_used_pts, v_pts_customer
    from loyalty_entries where sale_id = s.id and kind = 'points' and reason = 'used';
    if v_used_pts <= 0 then
      raise exception 'no_points_used' using errcode = '22023';
    end if;
    if exists (select 1 from loyalty_entries where sale_id = s.id and reason = 'given_back') then
      raise exception 'already_given_back' using errcode = '22023';
    end if;
  end if;
  -- Retail items go back to stock only when the whole sale is refunded (a part refund cannot say which items).
  if v_restock and (v_amount - v_tip_part < v_rest
                    or not exists (select 1 from sale_lines where sale_id = s.id and kind = 'retail')) then
    raise exception 'invalid_restock' using errcode = '22023';
  end if;
  select * into bu from businesses where id = s.business_id;
  select * into b from branches where id = s.branch_id;
  v_today := public.branch_today(s.branch_id);
  v_snap := s.tax_snapshot;
  -- Gift cards sold on the sale: refunded only with the whole sale and while every card is unused; the cards end.
  select coalesce(sum(net_minor), 0) into v_gift_sold from sale_lines where sale_id = s.id and kind = 'gift_card';
  if v_gift_sold > 0 then
    if v_amount - v_tip_part < v_rest then
      raise exception 'gift_card_refund_whole' using errcode = '22023';
    end if;
    if exists (select 1 from gift_cards where sale_id = s.id and (status <> 'active' or balance_minor < initial_minor)) then
      raise exception 'gift_card_used' using errcode = '22023';
    end if;
  end if;

  -- Packages and memberships paid on the sale (Release 3), as gift cards: refunded only with the whole sale, and a
  -- package only while none of its sessions was used. Unused sessions alone: Refund Unused Sessions on the package.
  select coalesce(sum(net_minor - vat_minor) filter (where kind = 'package'), 0),
         coalesce(sum(net_minor) filter (where kind = 'membership'), 0)
    into v_pkg_sold, v_ms_sold
  from sale_lines where sale_id = s.id;
  if v_pkg_sold > 0 or v_ms_sold > 0 or exists (select 1 from sale_lines where sale_id = s.id and kind = 'package') then
    if v_amount - v_tip_part < v_rest then
      raise exception 'prepaid_refund_whole' using errcode = '22023';
    end if;
    if exists (select 1 from customer_packages k join customer_package_items i on i.customer_package_id = k.id
               where k.sale_id = s.id and (k.status <> 'active' or i.used + i.refunded + i.expired > 0)) then
      raise exception 'package_used' using errcode = '22023';
    end if;
    -- A membership month with visits already used: only the owner's Cancel Membership can give it back.
    if exists (select 1 from sale_lines u join membership_periods pp on pp.id = u.membership_period_id
               where u.kind = 'membership_use' and pp.sale_id = s.id) then
      raise exception 'membership_used' using errcode = '22023';
    end if;
  end if;

  select coalesce(sum(net_minor - vat_minor), 0) into v_product from sale_lines where sale_id = s.id and kind = 'retail';
  if v_snap is not null then
    -- A credit note (brief B9): the part without the tip spread over the sale's revenue and each of its taxes, at the
    -- rates the sale charged (never today's), so a full refund gives back every tax exactly. Same sums as the app's
    -- creditNoteTaxes.
    v_tb := (v_snap ->> 'total_before_tip')::bigint;
    v_tparts := public.allocate_minor(v_amount - v_tip_part,
      array[greatest(v_tb - s.vat_minor, 0)]
      || coalesce((select array_agg((x ->> 'amount_minor')::bigint order by o) from jsonb_array_elements(v_snap -> 'taxes')
                   with ordinality y(x, o)), '{}'::bigint[]));
    v_svc := v_tb - s.vat_minor - v_product - v_gift_sold - v_pkg_sold;
    v_rparts := public.allocate_minor(v_tparts[1], array[greatest(v_svc, 0), v_product, v_gift_sold, v_pkg_sold]::bigint[]);
    v_pkg_part := v_rparts[4];
    v_tax2 := 0;
    for t in select x, o from jsonb_array_elements(v_snap -> 'taxes') with ordinality y(x, o) order by o loop
      v_taxes := v_taxes || jsonb_build_array(t.x || jsonb_build_object(
        'base_minor', -round((t.x ->> 'base_minor')::numeric * (v_amount - v_tip_part) / greatest(v_tb, 1))::bigint,
        'amount_minor', -v_tparts[t.o + 1]));
      if t.x ->> 'ledger' = 'tax2' then
        v_tax2 := v_tax2 + v_tparts[t.o + 1];
      end if;
    end loop;
    v_parts := array[v_rparts[1], v_rparts[2], v_amount - v_tip_part - v_tparts[1], v_tip_part]::bigint[];
    v_gift_part := v_rparts[3];
  else
    -- A sale from before the frozen copy: as before, pro-rata over service revenue, product revenue (ex VAT) and VAT,
    -- the second tax in proportion; the tip on its own.
    v_parts := public.allocate_minor(v_amount - v_tip_part,
      array[s.total_minor - s.vat_minor - s.tip_minor - v_product, v_product, s.vat_minor]::bigint[]) || v_tip_part;
    v_tax2 := case when s.vat_minor = 0 then 0 else round(v_parts[3] * s.tax2_minor::numeric / s.vat_minor)::bigint end;
    if v_parts[3] > 0 then
      v_taxes := jsonb_build_array(jsonb_build_object('code', upper(left(regexp_replace(b.tax_name, '[^A-Za-z]', '', 'g'), 10)),
        'label', jsonb_build_object('en', b.tax_name), 'rate', trim_scale(s.tax_rate_bps / 100.0),
        'amount_minor', -(v_parts[3] - v_tax2), 'ledger', 'tax1'));
      if v_tax2 > 0 then
        v_taxes := v_taxes || jsonb_build_array(jsonb_build_object('code', upper(left(regexp_replace(s.tax2_name, '[^A-Za-z]', '', 'g'), 10)),
          'label', jsonb_build_object('en', s.tax2_name), 'rate', trim_scale(s.tax2_rate_bps / 100.0),
          'amount_minor', -v_tax2, 'ledger', 'tax2'));
      end if;
    end if;
  end if;

  -- Its number in the branch's credit note series (CN-…), and what it prints, frozen.
  v_credit_no := public.next_receipt_no(s.branch_id, 'credit', v_today);
  v_credit := jsonb_build_object(
    'v', 1, 'kind', 'credit_note', 'credit_note_no', v_credit_no,
    'original_receipt_no', coalesce(s.receipt_no, '#' || s.number), 'original_date', s.business_date, 'date', v_today,
    'reason', btrim(p ->> 'reason'), 'method', v_method, 'amount', v_amount, 'tip', v_tip_part, 'taxes', v_taxes,
    'title', jsonb_build_object('key', 'receipt.creditNote'),
    'inclusive', coalesce((v_snap ->> 'inclusive')::boolean, s.tax_inclusive),
    'country', bu.country_code, 'currency', bu.currency, 'decimals', public.currency_decimals(bu.currency),
    'number_format', coalesce(v_snap ->> 'number_format',
                              (select number_format from tax_country_profiles where country_code = bu.country_code), 'en'),
    'time_zone', bu.timezone, 'language', coalesce(v_snap ->> 'language', b.receipt_language),
    'language_2', coalesce(v_snap ->> 'language_2', b.receipt_language_2),
    'seller', coalesce(v_snap -> 'seller', jsonb_build_object('business_name', bu.name, 'trade_name', bu.name,
      'legal_name', b.legal_name, 'branch_name', b.name, 'address', b.address, 'phone', b.phone,
      'tax_ids', case when s.vat_mode = 'on' and b.trn is not null
                      then jsonb_build_array(jsonb_build_object('label', jsonb_build_object('en', b.tax_id_label), 'value', b.trn))
                      else '[]'::jsonb end)));

  insert into refunds (sale_id, business_id, branch_id, business_date, amount_minor, tip_minor, method, reason, restock,
                       idempotency_key, created_by, credit_note_no, tax_snapshot)
  values (s.id, s.business_id, s.branch_id, v_today, v_amount, v_parts[4], v_method, btrim(p ->> 'reason'),
          v_restock, v_key, m.id, v_credit_no, v_credit)
  returning id into v_refund;

  if v_gift_sold > 0 then
    insert into gift_card_uses (gift_card_id, business_id, refund_id, amount_minor, created_by)
    select id, business_id, v_refund, -balance_minor, m.id from gift_cards where sale_id = s.id and balance_minor > 0;
    update gift_cards set status = 'cancelled', balance_minor = 0 where sale_id = s.id;
  end if;
  -- Packages and membership months paid on the sale end with it.
  update customer_package_items i set refunded = i.sessions - i.used - i.expired
  from customer_packages k where k.id = i.customer_package_id and k.sale_id = s.id;
  update customer_packages set status = 'refunded', ended_on = v_today where sale_id = s.id;
  update membership_periods set refunded = true where sale_id = s.id;
  update customer_memberships x set paid_until = coalesce(
      (select max(pp.ends_on) from membership_periods pp where pp.customer_membership_id = x.id and not pp.refunded),
      x.starts_on)
  where x.id in (select customer_membership_id from membership_periods where sale_id = s.id);
  update customer_memberships x set status = 'cancelled', cancelled_on = v_today
  where x.id in (select customer_membership_id from membership_periods where sale_id = s.id)
    and not exists (select 1 from membership_periods pp where pp.customer_membership_id = x.id and not pp.refunded);

  -- Who may refund (brief B2, rule 3): the owner; a manager with a reason, but not a sale they rang up or served (that
  -- needs a second person's PIN); the front desk with a manager's or the owner's PIN. Every refund is in Approvals.
  v_cap := public.role_level(m.role, 'refund');
  v_own := s.created_by = m.id
           or exists (select 1 from employees e where e.member_id = m.id
                      and (e.id = s.employee_id or e.id in (select employee_id from sale_lines where sale_id = s.id)));
  if v_cap = 'pin' or (v_cap = 'reason' and v_own) then
    perform public.use_approval(nullif(p ->> 'approval_id', '')::uuid, m.id, s.branch_id, 'refund', v_amount, null,
                                'refund', v_refund);
  else
    perform public.log_approval(m.id, s.branch_id, 'refund', v_amount, null, p ->> 'reason', 'refund', v_refund);
  end if;

  if v_restock then
    -- Back in at the cost they went out at; the average cost takes them in like a purchase.
    for r in
      select sm.item_id, -sum(sm.qty_delta) as qty, max(sm.unit_cost_minor) as cost
      from stock_movements sm
      where sm.ref_type = 'sale' and sm.ref_id = s.id and sm.reason = 'retail_sale'
      group by sm.item_id
    loop
      v_recost := v_recost + public.stock_in(r.item_id, s.branch_id, r.qty, r.cost);
      insert into stock_movements (business_id, branch_id, item_id, qty_delta, reason, unit_cost_minor, ref_type, ref_id,
                                   note, created_by)
      values (s.business_id, s.branch_id, r.item_id, r.qty, 'reversal', r.cost, 'refund', v_refund,
              btrim(p ->> 'reason'), m.id);
      v_back := v_back + round(r.qty * r.cost)::bigint;
    end loop;
  end if;

  perform public.post_journal(s.business_id, s.branch_id, v_today, 'refund', v_refund,
    'Credit note ' || v_credit_no || ' for ' || coalesce(s.receipt_no, '#' || s.number), m.id,
    jsonb_build_array(
      jsonb_build_object('account', 'service_revenue', 'debit', v_parts[1]),
      jsonb_build_object('account', 'gift_cards', 'debit', v_gift_part),
      jsonb_build_object('account', 'prepaid_customers', 'debit', v_pkg_part),
      jsonb_build_object('account', 'product_revenue', 'debit', v_parts[2]),
      jsonb_build_object('account', 'vat_payable', 'debit', v_parts[3] - v_tax2),
      jsonb_build_object('account', 'tax2_payable', 'debit', v_tax2),
      jsonb_build_object('account', 'tips_payable', 'debit', v_parts[4]),
      jsonb_build_object('account', public.method_account(v_method), 'credit', v_amount),
      jsonb_build_object('account', 'inventory', 'debit', v_back),
      jsonb_build_object('account', 'cost_of_goods_sold', 'credit', v_back)));

  perform public.post_stock_recost(s.business_id, s.branch_id, 'refund', v_refund, m.id, v_recost);

  update sales set
    refunded_minor = refunded_minor + v_amount,
    -- Refunded once nothing but a kept tip is left.
    status = case when refunded_minor + v_amount >= total_minor or v_amount - v_tip_part >= v_rest
                  then 'refunded' else 'partially_refunded' end::sale_status
  where id = s.id;

  perform public.write_audit(s.business_id, s.branch_id, m.id, 'refund', 'sale', s.id,
    'Refunded ' || public.fmt_money(v_amount, bu.currency) || ' on ' || coalesce(s.receipt_no, '#' || s.number)
    || ' (' || v_credit_no || '): ' || btrim(p ->> 'reason'));

  -- Release 3.1 (choice 9): the points used on the sale given back, when asked, in proportion to the money refunded
  -- (without the tip) and rounded down, as points earned are taken back: all of them for the whole sale, half for half
  -- the money. Once per sale; in the activity log. Before the points earned are taken back, so what this sale earned
  -- comes off what is given back.
  if v_give then
    v_given := floor(v_used_pts::numeric * (v_amount - v_tip_part) / greatest(s.total_minor - s.tip_minor, 1))::int;
    if v_given > 0 then
      perform public.loyalty_balance(v_pts_customer, v_today, true);
      insert into loyalty_entries (business_id, branch_id, customer_id, kind, delta, reason, business_date, sale_id, note,
                                   created_by)
      values (s.business_id, s.branch_id, v_pts_customer, 'points', v_given, 'given_back', v_today, s.id, v_credit_no, m.id);
      perform public.write_audit(s.business_id, s.branch_id, m.id, 'update', 'customer', v_pts_customer,
        'Gave back ' || v_given::int || ' points used on sale ' || coalesce(s.receipt_no, '#' || s.number) || ': '
        || btrim(p ->> 'reason'), null,
        jsonb_build_object('points', v_given, 'used', v_used_pts, 'refund_id', v_refund));
    end if;
  end if;
  -- Stamps and points earned on the refunded part come back off (Arafath, 17 Dec; never below 0).
  perform public.loyalty_refund_takeback(s.id, v_refund, m.id, s.branch_id, v_today);

  select * into s from sales where id = s.id;
  return jsonb_build_object('refund_id', v_refund, 'credit_note_no', v_credit_no, 'refunded_minor', s.refunded_minor,
    'status', s.status, 'points_given_back', v_given, 'repeated', false);
end;
$$;

-- Before a refund is approved, as in migration 169, plus Give Back Points Used: what it would give back for this amount
-- (give_back), the points the sale used (sale_points_used), whether they were given back already (given_back_done), and
-- the points the customer has already used that a refund with the give back could not take back
-- (points_used_with_give_back).
create or replace function public.refund_loyalty_preview(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_branch uuid := (p ->> 'branch_id')::uuid;
  m members := public.require_can(v_branch, 'refund');
  v_today date := public.branch_today(v_branch);
  v_amount bigint := greatest(coalesce(nullif(p ->> 'amount_minor', '')::bigint, 0), 0);
  s sales;
  ls loyalty_settings;
  v_customer uuid;
  v_before bigint;
  k0 record;
  k1 record;
  v_bal record;
  v_stamps int := 0;
  v_points int := 0;
  v_used int := 0;
  v_give int := 0;
  v_done boolean := false;
  v_points_give int := 0;
begin
  select * into s from sales where business_id = m.business_id and id = coalesce(
    nullif(p ->> 'sale_id', '')::uuid,
    (select sale_id from customer_packages where id = nullif(p ->> 'customer_package_id', '')::uuid),
    (select pr.sale_id from membership_periods pr
     where pr.customer_membership_id = nullif(p ->> 'customer_membership_id', '')::uuid and not pr.refunded
       and pr.starts_on <= v_today and v_today < pr.ends_on));
  if s.id is not null and nullif(p ->> 'sale_id', '') is not null then
    select coalesce(-sum(delta), 0)::int into v_used from loyalty_entries
    where sale_id = s.id and kind = 'points' and reason = 'used';
    v_done := exists (select 1 from loyalty_entries where sale_id = s.id and reason = 'given_back');
    if v_used > 0 and not v_done then
      v_give := floor(v_used::numeric * least(v_amount, greatest(s.total_minor - s.tip_minor, 0))
                      / greatest(s.total_minor - s.tip_minor, 1))::int;
    end if;
  end if;
  select customer_id into v_customer from loyalty_entries where sale_id = s.id and reason = 'earned' limit 1;
  if s.id is not null and v_customer is not null and v_amount > 0 then
    select coalesce(sum(amount_minor - tip_minor), 0) into v_before from refunds where sale_id = s.id;
    select * into k0 from public.loyalty_kept(s.id, v_before);
    select * into k1 from public.loyalty_kept(s.id, v_before + v_amount);
    select * into v_bal from public.loyalty_balance(v_customer, v_today);
    v_stamps := greatest(k0.stamps - k1.stamps - greatest(v_bal.stamps, 0), 0);
    v_points := greatest(k0.points - k1.points - greatest(v_bal.points, 0), 0);
    v_points_give := greatest(k0.points - k1.points - greatest(v_bal.points + v_give, 0), 0);
  end if;
  select * into ls from loyalty_settings where business_id = m.business_id;
  return jsonb_build_object('stamps_used', v_stamps, 'points_used', v_points,
    'points_used_minor', case when coalesce(ls.points_reward_points, 0) > 0
                              then round(v_points::numeric * ls.points_reward_minor / ls.points_reward_points)::bigint
                              else 0 end,
    'sale_points_used', v_used, 'give_back', v_give, 'given_back_done', v_done,
    'points_used_with_give_back', v_points_give);
end;
$$;

-- The shared receipt, as in migration 170, plus the customer's number and each membership line's terms.
create or replace function public.public_receipt(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  s sales;
  b branches;
  bu businesses;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{24}$' then
    raise exception 'invalid_token' using errcode = '22023';
  end if;
  select * into s from sales where receipt_token = p_token;
  if s.id is null then
    return null;
  end if;
  select * into b from branches where id = s.branch_id;
  select * into bu from businesses where id = s.business_id;
  return jsonb_build_object(
    'sale', jsonb_build_object(
      'number', s.number, 'receipt_no', s.receipt_no, 'tax_snapshot', s.tax_snapshot,
      'created_at', s.created_at, 'customer_name', s.customer_name,
      'customer_number', (select number from customers where id = s.customer_id),
      'subtotal_minor', s.subtotal_minor, 'discount_minor', s.discount_minor, 'vat_mode', s.vat_mode,
      'vat_minor', s.vat_minor, 'tax_rate_bps', s.tax_rate_bps, 'tax_inclusive', s.tax_inclusive,
      'tax2_name', s.tax2_name, 'tax2_rate_bps', s.tax2_rate_bps, 'tax2_minor', s.tax2_minor,
      'tip_minor', s.tip_minor, 'total_minor', s.total_minor, 'deposit_applied_minor', s.deposit_applied_minor,
      'gift_card_minor', s.gift_card_minor, 'cash_rounding_minor', s.cash_rounding_minor,
      'refunded_minor', s.refunded_minor, 'fiscal_qr', s.fiscal_qr, 'fiscal_ids', s.fiscal_ids,
      'review_link', s.review_link,
      'employees', (select jsonb_build_object('full_name', e.full_name) from employees e where e.id = s.employee_id),
      'sale_lines', coalesce((select jsonb_agg(jsonb_build_object(
          'kind', l.kind, 'qty', l.qty, 'name_snapshot', l.name_snapshot, 'unit_price_minor', l.unit_price_minor,
          'benefit', l.benefit, 'customer_package_item_id', l.customer_package_item_id,
          'customer_package_id', l.customer_package_id, 'customer_membership_id', l.customer_membership_id,
          'membership_terms', case when l.kind = 'membership'
                                   then (select x.terms from customer_memberships x where x.id = l.customer_membership_id) end,
          'discount_minor', l.discount_minor, 'net_minor', l.net_minor, 'vat_minor', l.vat_minor,
          'tax_category', l.tax_category, 'tax_codes', l.tax_codes, 'item_code', l.item_code,
          'employees', (select jsonb_build_object('full_name', e.full_name) from employees e where e.id = l.employee_id)))
          from sale_lines l where l.sale_id = s.id), '[]'),
      'sale_payments', coalesce((select jsonb_agg(jsonb_build_object('method', p.method, 'amount_minor', p.amount_minor))
          from sale_payments p where p.sale_id = s.id), '[]')),
    'seller', jsonb_build_object(
      'business_name', bu.name, 'country_code', bu.country_code, 'currency', bu.currency, 'timezone', bu.timezone,
      'branch_name', b.name, 'address', b.address, 'phone', b.phone,
      'trn', case when s.vat_mode = 'on' then b.trn end, 'tax_name', b.tax_name, 'tax_id_label', b.tax_id_label,
      'legal_name', b.legal_name, 'licence_label', b.licence_label, 'licence_number', b.licence_number,
      'logo_path', b.logo_path));
end;
$$;

-- Release 3.1, part H item 27 (approved by Arafath 20 Dec 2026): the customer's number wherever a customer shows, on
-- stylists' queue and calendar rows too. A stylist can't read the customer book itself, so their rows had no number.
-- Like the Member badge (customer_member_status, 173), this gives everyone who may see customers (owner, manager, front
-- desk, a stylist for their own clients; not the accountant) the number of each customer already on their screen, and
-- nothing else about them: no name, phone or notes. Only customers of the caller's own salon; never signed out.
create function public.customer_numbers(p_branch uuid, p_ids uuid[]) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  m members := public.require_can(p_branch, 'viewCustomers');
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object('customer_id', c.id, 'number', c.number) order by c.number)
    from customers c
    where c.business_id = m.business_id and c.id = any (p_ids) and c.number is not null), '[]'::jsonb);
end;
$$;
revoke execute on function public.customer_numbers(uuid, uuid[]) from public, anon;
grant execute on function public.customer_numbers(uuid, uuid[]) to authenticated;


do $dry$
declare d text; j jsonb;
begin
  if (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'cancel_membership') <> 1 or (select md5(p.prosrc) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'cancel_membership') <> '39bacffd7a7090dc15e10abeb571724e' then raise exception 'function % not as in the repo', 'cancel_membership'; end if;
  if (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'card_customer') <> 1 or (select md5(p.prosrc) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'card_customer') <> 'e32afbd965e2b6faed1880283fd95ee8' then raise exception 'function % not as in the repo', 'card_customer'; end if;
  if (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'create_sale') <> 1 or (select md5(p.prosrc) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'create_sale') <> '3266f3f9599f199ac77ec93fb8a7b69e' then raise exception 'function % not as in the repo', 'create_sale'; end if;
  if (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'customer_balances') <> 1 or (select md5(p.prosrc) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'customer_balances') <> '814d4cbb968f94f9ced467b25ba22a8e' then raise exception 'function % not as in the repo', 'customer_balances'; end if;
  if (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'customer_benefits') <> 1 or (select md5(p.prosrc) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'customer_benefits') <> '81db5ee8766461c00e8b9e43352ce802' then raise exception 'function % not as in the repo', 'customer_benefits'; end if;
  if (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'customer_by_number') <> 1 or (select md5(p.prosrc) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'customer_by_number') <> 'b037d18f824fef1a11815ad16cb51fa2' then raise exception 'function % not as in the repo', 'customer_by_number'; end if;
  if (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'customer_card') <> 1 or (select md5(p.prosrc) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'customer_card') <> 'dd1c5f06097bff007fadde1fa5f83c3e' then raise exception 'function % not as in the repo', 'customer_card'; end if;
  if (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'customer_gift_balance') <> 1 or (select md5(p.prosrc) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'customer_gift_balance') <> '48e2c816f526bf1fdd25161b3868d118' then raise exception 'function % not as in the repo', 'customer_gift_balance'; end if;
  if (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'customer_member_status') <> 1 or (select md5(p.prosrc) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'customer_member_status') <> '5c6412f4e9133100d92869cba3224669' then raise exception 'function % not as in the repo', 'customer_member_status'; end if;
  if (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'customer_no') <> 1 or (select md5(p.prosrc) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'customer_no') <> 'a77abf3c457119f70b19a485a17b169a' then raise exception 'function % not as in the repo', 'customer_no'; end if;
  if (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'customer_number_rule') <> 1 or (select md5(p.prosrc) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'customer_number_rule') <> '3780cfc0754f00f03a88d9da365094d0' then raise exception 'function % not as in the repo', 'customer_number_rule'; end if;
  if (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'customer_numbers') <> 1 or (select md5(p.prosrc) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'customer_numbers') <> '5276a4595286d1b43f39375eedbfe93e' then raise exception 'function % not as in the repo', 'customer_numbers'; end if;
  if (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'customers_with_phone') <> 1 or (select md5(p.prosrc) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'customers_with_phone') <> '8a2db0b1a47172de1e5c7a1271783604' then raise exception 'function % not as in the repo', 'customers_with_phone'; end if;
  if (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'delete_service') <> 1 or (select md5(p.prosrc) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'delete_service') <> '0ba8a604646e5343022ecde7ee599e73' then raise exception 'function % not as in the repo', 'delete_service'; end if;
  if (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'mark_services_checked') <> 1 or (select md5(p.prosrc) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'mark_services_checked') <> 'd637cda7babf2ec6f6fa52d610761db2' then raise exception 'function % not as in the repo', 'mark_services_checked'; end if;
  if (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'membership_held_until') <> 1 or (select md5(p.prosrc) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'membership_held_until') <> '8c6fa636060429dcae5f34909dc456ad' then raise exception 'function % not as in the repo', 'membership_held_until'; end if;
  if (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'membership_json') <> 1 or (select md5(p.prosrc) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'membership_json') <> 'b34c2f3fa3a0eede6899cce475800570' then raise exception 'function % not as in the repo', 'membership_json'; end if;
  if (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'membership_pause_days') <> 1 or (select md5(p.prosrc) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'membership_pause_days') <> 'e74e89164460a87956534b05740323e7' then raise exception 'function % not as in the repo', 'membership_pause_days'; end if;
  if (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'membership_state') <> 1 or (select md5(p.prosrc) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'membership_state') <> '3c4ecda457f9d431fc795ff941b9cf5a' then raise exception 'function % not as in the repo', 'membership_state'; end if;
  if (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'pause_membership') <> 1 or (select md5(p.prosrc) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'pause_membership') <> '425099f0da0e87d60d69d43e3fe4f5f4' then raise exception 'function % not as in the repo', 'pause_membership'; end if;
  if (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'prepaid_counts') <> 1 or (select md5(p.prosrc) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'prepaid_counts') <> '4a2cb00d85abd43aece04ff5f2d24811' then raise exception 'function % not as in the repo', 'prepaid_counts'; end if;
  if (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'public_card') <> 1 or (select md5(p.prosrc) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'public_card') <> 'a97341832ed52d9c8de66e3451043edd' then raise exception 'function % not as in the repo', 'public_card'; end if;
  if (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'public_receipt') <> 1 or (select md5(p.prosrc) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'public_receipt') <> 'da560e66a005b6462341b9ceb1e2b625' then raise exception 'function % not as in the repo', 'public_receipt'; end if;
  if (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'refund_loyalty_preview') <> 1 or (select md5(p.prosrc) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'refund_loyalty_preview') <> '216aa56316992173beebce987dc8c064' then raise exception 'function % not as in the repo', 'refund_loyalty_preview'; end if;
  if (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'refund_sale') <> 1 or (select md5(p.prosrc) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'refund_sale') <> '0c115468d55827a362fc90b330e5709a' then raise exception 'function % not as in the repo', 'refund_sale'; end if;
  if (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'save_loyalty') <> 1 or (select md5(p.prosrc) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'save_loyalty') <> '8fa43587bd28fb9630c872c924da31f2' then raise exception 'function % not as in the repo', 'save_loyalty'; end if;
  if (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'save_membership') <> 1 or (select md5(p.prosrc) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'save_membership') <> 'f0bfe32d5efd1cb5ea74a490bbd699c4' then raise exception 'function % not as in the repo', 'save_membership'; end if;
  if (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'save_service') <> 1 or (select md5(p.prosrc) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'save_service') <> '5d7992bd16fc8c2f986e626bb8c6e3c8' then raise exception 'function % not as in the repo', 'save_service'; end if;
  if (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'sell_again_membership') <> 1 or (select md5(p.prosrc) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'sell_again_membership') <> '4722e292129e67a9b9a54c33164232ec' then raise exception 'function % not as in the repo', 'sell_again_membership'; end if;
  if (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'sell_again_package') <> 1 or (select md5(p.prosrc) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'sell_again_package') <> '0eb9e545196b0c3ec010dfa86eca9562' then raise exception 'function % not as in the repo', 'sell_again_package'; end if;
  if (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'set_membership_notes') <> 1 or (select md5(p.prosrc) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'set_membership_notes') <> '874f2b372019c42a38ded9563374c2ad' then raise exception 'function % not as in the repo', 'set_membership_notes'; end if;
  if exists (select 1 from _acl a join pg_proc p on p.proname = a.proname and p.pronamespace = 'public'::regnamespace
             where p.proacl::text is distinct from a.proacl) then
    raise exception 'who may call a replaced function changed';
  end if;
  if exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('card_customer', 'customer_by_number', 'customer_card', 'customer_gift_balance', 'customer_member_status', 'customer_no', 'customer_number_rule', 'customer_numbers', 'customers_with_phone', 'delete_service', 'mark_services_checked', 'membership_held_until', 'membership_pause_days', 'pause_membership', 'prepaid_counts', 'public_card', 'sell_again_membership', 'sell_again_package', 'set_membership_notes')
             and ((p.prosecdef and has_function_privilege('anon', p.oid, 'execute') and p.proname in ('card_customer', 'customer_by_number', 'customer_card', 'customer_gift_balance', 'customer_member_status', 'customer_no', 'customer_number_rule', 'customer_numbers', 'customers_with_phone', 'delete_service', 'mark_services_checked', 'membership_held_until', 'membership_pause_days', 'pause_membership', 'prepaid_counts', 'sell_again_membership', 'sell_again_package', 'set_membership_notes'))
                  or not coalesce(p.proconfig, '{}') @> array['search_path=public'])) then
    raise exception 'a new function with the database''s rights callable without signing in, or without a fixed search path';
  end if;
  select to_jsonb(a) into j from (select
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.sales t) as fp_sales,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.sale_lines t) as fp_sale_lines,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.sale_payments t) as fp_sale_payments,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.refunds t) as fp_refunds,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.journal_entries t) as fp_journal_entries,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.journal_lines t) as fp_journal_lines,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.stock_movements t) as fp_stock_movements,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.loyalty_entries t) as fp_loyalty_entries,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['number']::text[])::text, ',' order by t.id::text)), '') from public.customers t) as fp_customers,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['services_checked_at']::text[])::text, ',' order by t.id::text)), '') from public.businesses t) as fp_businesses,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.services t) as fp_services,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['points_earn', 'points_earn_minor']::text[])::text, ',' order by t.business_id::text)), '') from public.loyalty_settings t) as fp_loyalty_settings,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.business_id::text || t.service_id::text)), '') from public.loyalty_services t) as fp_loyalty_services,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['daily_limit', 'joining_fee_minor', 'max_pause_days', 'min_months', 'terms']::text[])::text, ',' order by t.id::text)), '') from public.memberships t) as fp_memberships,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['daily_limit', 'joining_fee_minor', 'max_pause_days', 'min_months', 'notes', 'terms']::text[])::text, ',' order by t.id::text)), '') from public.customer_memberships t) as fp_customer_memberships,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.membership_periods t) as fp_membership_periods,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.packages t) as fp_packages,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.customer_packages t) as fp_customer_packages,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.gift_cards t) as fp_gift_cards,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.audit_log t) as fp_audit_log) a;
  select string_agg(k, ', ') into d from _fp b, jsonb_each_text(to_jsonb(b)) e(k, v) where v is distinct from j ->> k;
  if d is not null then
    raise exception 'existing rows changed: %', d;
  end if;
  if exists (select 1 from public.customers c where c.number is distinct from (select x.n from (select id, row_number() over (partition by business_id order by created_at, id) n from public.customers) x where x.id = c.id)) then raise exception 'a customer number not in the order they were added'; end if;
  if (select count(*) from public.customer_counters) <> (select count(*) from public.businesses) or exists (select 1 from public.customer_counters k where k.next_number <> 1 + coalesce((select max(number) from public.customers c where c.business_id = k.business_id), 0)) then raise exception 'a salon without the right next customer number'; end if;
  if exists (select 1 from public.loyalty_settings s join public.businesses b on b.id = s.business_id where round(s.points_earn::numeric * power(10::numeric, public.currency_decimals(b.currency)) / s.points_earn_minor, 3) <> s.points_per_unit) then raise exception 'a points rule that is not the same as before'; end if;
  if exists (select 1 from public.businesses where services_checked_at is null) then raise exception 'a salon without services_checked_at'; end if;
  if exists (select 1 from public.memberships where terms is not null or daily_limit is not null or joining_fee_minor is not null or min_months is not null or max_pause_days is not null) or exists (select 1 from public.customer_memberships where terms is not null or daily_limit is not null or joining_fee_minor is not null or min_months is not null or max_pause_days is not null or notes is not null) then raise exception 'an existing membership got a rule'; end if;
  if exists (select 1 from pg_class where relnamespace = 'public'::regnamespace and relname in ('customer_counters', 'customer_cards', 'membership_pauses') and not relrowsecurity) then raise exception 'a new table without row level security'; end if;
  if (select count(*) from public.customer_cards) + (select count(*) from public.membership_pauses) <> 0 then raise exception 'cards or pauses made by the release'; end if;
  raise exception 'DRY RUN OK, ROLLING BACK: step 2, 31 functions as in the repo (12 replaced, keeping who may call them; 19 new, none with the database''s rights callable without signing in but public_card), no existing row changed in sales, sale_lines, sale_payments, refunds, journal_entries, journal_lines, stock_movements, loyalty_entries, customers, businesses, services, loyalty_settings, loyalty_services, memberships, customer_memberships, membership_periods, packages, customer_packages, gift_cards, audit_log';
end
$dry$;
rollback;
