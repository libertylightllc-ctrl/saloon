-- Console Part 2.2 (still-open brief of 29 Nov 2026): a numbered invoice for every plan payment.
--
-- Every recorded plan payment with an amount (Console "Switch on plan", or a card payment through Creem) gets an
-- invoice in the same transaction: SLQ-<year>-<number>, numbered without gaps per year (a payment that is rolled back
-- takes its number with it). Test salons, the demo salons and Creem test cards get their own series,
-- TEST-<year>-<number>, so the real series has only real payments. The year and date are Dubai's.
--
-- An invoice keeps what it said when it was issued: the seller (Settings → Company), the salon (its name, and its
-- first branch's legal name, address and TRN), the period, the amount and the tax. Invoices issued before the
-- company's details were typed take them once the company's name is saved. Tax (Settings → Tax, Part 2.3): a card
-- payment says "Tax handled by Creem (merchant of record)"; a bank or other payment shows VAT, taken out of the amount
-- paid, only while Saloqo is registered. A payment marked Void (or Test, or of a salon later marked as a test salon)
-- keeps its invoice and number, which then shows "VOID". Nothing is deleted.
--
-- Payments recorded before today are numbered now, oldest first. The owner downloads them in Plan & billing; the
-- console lists them on the salon's sheet and in Plans. The console can say how a salon paid (bank transfer or other).

alter table public.plan_events add column method text check (method in ('card', 'bank', 'other'));

create table public.invoice_counters (
  series text not null check (series in ('SLQ', 'TEST')),
  year int not null check (year between 2000 and 2999),
  last_seq int not null check (last_seq > 0),
  primary key (series, year)
);
comment on table public.invoice_counters is 'The last invoice number per series and year (console Part 2.2): numbers have no gaps.';
alter table public.invoice_counters enable row level security;
revoke all on table public.invoice_counters from public, anon, authenticated;

create table public.plan_invoices (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null unique references public.plan_events (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete cascade,
  series text not null check (series in ('SLQ', 'TEST')),
  year int not null check (year between 2000 and 2999),
  seq int not null check (seq > 0),
  number text generated always as (
    series || '-' || year::text || '-' || case when seq < 10000 then lpad(seq::text, 4, '0') else seq::text end) stored,
  -- The payment's date, in Dubai.
  issued_on date not null,
  months int check (months between 1 and 36),
  period_from date,
  period_to date,
  -- What was paid, VAT included.
  amount_minor bigint not null check (amount_minor > 0),
  currency text not null,
  method text not null check (method in ('card', 'bank', 'other')),
  -- creem: Creem is the merchant of record; vat: VAT at tax_rate_bps, taken out of the amount; none: not registered.
  tax_mode text not null check (tax_mode in ('creem', 'vat', 'none')),
  tax_rate_bps int check (tax_rate_bps between 0 and 3000),
  net_minor bigint not null,
  tax_minor bigint not null check (tax_minor >= 0),
  seller jsonb not null,
  buyer jsonb not null,
  created_at timestamptz not null default now(),
  unique (series, year, seq),
  check (net_minor + tax_minor = amount_minor),
  check ((tax_mode = 'vat') = (tax_rate_bps is not null))
);
comment on table public.plan_invoices is
  'An invoice per plan payment (console Part 2.2), as it was issued. Read through my_invoices() and admin_invoices().';
create index plan_invoices_business on public.plan_invoices (business_id, issued_on desc);
alter table public.plan_invoices enable row level security;
-- No policies: read through my_invoices() / admin_invoices(); written only by issue_plan_invoice().
revoke all on table public.plan_invoices from public, anon, authenticated;

-- The seller as an invoice prints it (Settings → Company, Part 1).
create function public.invoice_seller() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'company_name', s.company_name, 'company_name_ar', s.company_name_ar, 'company_type', s.company_type,
    'company_authority', s.company_authority, 'licence_number', s.licence_number,
    'company_address', s.company_address, 'company_address_ar', s.company_address_ar,
    'company_trn', s.company_trn, 'support_email', s.support_email)
  from platform_settings s where s.id;
$$;

-- The salon as an invoice prints it: its name and code, and its first branch's legal name, address and TRN.
create function public.invoice_buyer(p_business uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'salon', b.name, 'code', b.code, 'country_code', b.country_code,
    'legal_name', coalesce(br.legal_name, ''), 'address', coalesce(br.address, ''),
    'trn', coalesce(br.trn, ''), 'tax_id_label', coalesce(br.tax_id_label, ''))
  from businesses b
  left join lateral (select x.legal_name, x.address, x.trn, x.tax_id_label from branches x
                     where x.business_id = b.id order by x.created_at limit 1) br on true
  where b.id = p_business;
$$;

-- Issues the invoice of a plan payment (once; a payment of 0 has none).
create function public.issue_plan_invoice(p_event uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  e plan_events;
  b businesses;
  v_id uuid;
  v_series text;
  v_year int;
  v_seq int;
  v_method text;
  v_mode text;
  v_rate int;
  v_net bigint;
begin
  select * into e from plan_events where id = p_event;
  if e.id is null or e.kind <> 'activate' or coalesce(e.amount_minor, 0) <= 0 then
    return null;
  end if;
  select id into v_id from plan_invoices where event_id = e.id;
  if v_id is not null then
    return v_id;
  end if;
  select * into b from businesses where id = e.business_id;
  v_series := case when b.is_demo or public.is_test_salon(b.id) or coalesce(e.note, '') like 'Card payment (Creem, test)%'
                   then 'TEST' else 'SLQ' end;
  v_year := extract(year from e.created_at at time zone 'Asia/Dubai')::int;
  insert into invoice_counters (series, year, last_seq) values (v_series, v_year, 1)
  on conflict (series, year) do update set last_seq = invoice_counters.last_seq + 1
  returning last_seq into v_seq;
  v_method := coalesce(e.method,
                       case when coalesce(e.note, '') like 'Card payment (Creem%' then 'card'
                            when coalesce(e.note, '') ilike '%bank%' then 'bank' else 'other' end);
  if v_method = 'card' then
    v_mode := 'creem';
  else
    v_rate := public.plan_tax_rate(b.id);
    v_mode := case when v_rate is null then 'none' else 'vat' end;
  end if;
  v_net := case when v_mode = 'vat' then round(e.amount_minor::numeric * 10000 / (10000 + v_rate))::bigint
                else e.amount_minor end;
  insert into plan_invoices (event_id, business_id, series, year, seq, issued_on, months, period_from, period_to,
                             amount_minor, currency, method, tax_mode, tax_rate_bps, net_minor, tax_minor, seller, buyer)
  values (e.id, b.id, v_series, v_year, v_seq, (e.created_at at time zone 'Asia/Dubai')::date, e.months,
          case when e.paid_until is not null and e.months is not null
               then (e.paid_until - make_interval(months => e.months) + interval '1 day')::date end,
          e.paid_until, e.amount_minor, coalesce(e.currency, b.currency), v_method, v_mode, v_rate, v_net,
          e.amount_minor - v_net, public.invoice_seller(), public.invoice_buyer(b.id))
  returning id into v_id;
  return v_id;
end;
$$;

-- Payments recorded before today, oldest first.
do $$
declare
  r record;
begin
  for r in select e.id from plan_events e where e.kind = 'activate' and coalesce(e.amount_minor, 0) > 0
           order by e.created_at, e.id loop
    perform public.issue_plan_invoice(r.id);
  end loop;
end $$;

create function public.plan_events_issue_invoice() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.issue_plan_invoice(new.id);
  return null;
end;
$$;
create trigger plan_events_invoice after insert on public.plan_events
for each row when (new.kind = 'activate' and new.amount_minor > 0)
execute function public.plan_events_issue_invoice();

-- Invoices issued while the company had no name take its details when the name is first saved.
create function public.invoices_take_company() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update plan_invoices set seller = public.invoice_seller() where seller ->> 'company_name' = '';
  return null;
end;
$$;
create trigger platform_settings_invoice_seller after update of company_name on public.platform_settings
for each row when (old.company_name = '' and new.company_name <> '')
execute function public.invoices_take_company();

-- An invoice as the app prints it; "void" when its payment is marked Void, or (real series) not counted any more.
create function public.invoice_json(p_id uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select (to_jsonb(i) - 'seller' - 'created_at') || jsonb_build_object(
    'seller', case when i.seller ->> 'company_name' = '' then public.invoice_seller() else i.seller end,
    'paid_at', e.created_at,
    'void', exists (select 1 from payment_marks pm where pm.event_id = i.event_id and pm.mark = 'void')
            or (i.series = 'SLQ' and not public.payment_counted(i.event_id, i.business_id)))
  from plan_invoices i join plan_events e on e.id = i.event_id
  where i.id = p_id;
$$;

-- The salon's invoices, newest first: its owners only.
create function public.my_invoices(p_business uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_role(p_business, array['owner']::member_role[]) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return coalesce((select jsonb_agg(public.invoice_json(i.id) order by e.created_at desc)
                   from plan_invoices i join plan_events e on e.id = i.event_id where i.business_id = p_business), '[]'::jsonb);
end;
$$;

-- Every invoice, or one salon's, newest first: platform owners only.
create function public.admin_invoices(p_business uuid default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return coalesce((select jsonb_agg(public.invoice_json(i.id) order by e.created_at desc)
                   from plan_invoices i join plan_events e on e.id = i.event_id
                   where p_business is null or i.business_id = p_business), '[]'::jsonb);
end;
$$;

-- "Switch on plan" also says how the salon paid (bank transfer or other); a card payment is always "card".
drop function public.admin_activate(uuid, integer, bigint, text);
create function public.admin_activate(p_business uuid, p_months integer, p_amount_minor bigint, p_note text,
                                      p_method text default null)
returns date language plpgsql security definer set search_path = public as $$
declare
  v_today date := public.business_today(p_business);
  v_current date;
  v_until date;
  v_request plan_events;
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_months is null or p_months not between 1 and 36 or coalesce(p_amount_minor, 0) < 0 then
    raise exception 'invalid_amount' using errcode = '22023';
  end if;
  if p_method is not null and p_method not in ('bank', 'other') then
    raise exception 'invalid_setting' using errcode = '22023';
  end if;
  select * into v_request from plan_events e where e.business_id = p_business and e.kind = 'request'
    and not exists (select 1 from plan_events a where a.business_id = p_business and a.kind in ('activate', 'end', 'decline', 'offer')
                    and a.created_at > e.created_at)
    order by e.created_at desc limit 1;
  -- Paid time runs on from the end of a running plan or free time (no free day is lost); otherwise from today
  -- (1 month from 29 Sep runs to 28 Oct).
  select greatest(paid_until, case when access_type in ('trial', 'pilot') then free_until end) into v_current
  from subscriptions where business_id = p_business;
  v_until := (greatest(coalesce(v_current, v_today - 1), v_today - 1) + make_interval(months => p_months))::date;
  insert into subscriptions (business_id, paid_until, trial, access_type) values (p_business, v_until, false, 'paid')
  on conflict (business_id) do update set paid_until = excluded.paid_until, trial = false, updated_at = now(),
    access_type = case when subscriptions.access_type = 'comp' then 'comp' else 'paid' end;
  insert into plan_events (business_id, kind, months, amount_minor, currency, paid_until, note, created_by, method)
  values (p_business, 'activate', p_months, p_amount_minor,
          case when v_request.months = p_months and v_request.currency is not null then v_request.currency
               else (select currency from public.plan_price(p_business)) end,
          v_until, nullif(btrim(coalesce(p_note, '')), ''), auth.uid(), p_method);
  return v_until;
end;
$$;

revoke execute on function public.invoice_seller(), public.invoice_buyer(uuid), public.issue_plan_invoice(uuid),
  public.plan_events_issue_invoice(), public.invoices_take_company(), public.invoice_json(uuid),
  public.my_invoices(uuid), public.admin_invoices(uuid), public.admin_activate(uuid, integer, bigint, text, text)
  from public, anon, authenticated;
grant execute on function public.my_invoices(uuid), public.admin_invoices(uuid),
  public.admin_activate(uuid, integer, bigint, text, text) to authenticated;
