-- Release 3.1 (the owner's brief of 20 Dec 2026, part H): customers easy to tell apart and easy to recognise.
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
