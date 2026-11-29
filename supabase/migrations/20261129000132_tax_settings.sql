-- Console Part 2.3 (still-open brief of 29 Nov 2026): Settings → Tax. Registered for VAT yes / no; the TRN is the
-- company's (Settings → Company, Part 1); a VAT rate per country (the salon's country decides the rate on its
-- invoice). Card payments through Creem: Creem is the merchant of record and handles the tax ("Tax handled by Creem");
-- bank and other recorded payments show VAT on the invoice only while registered, taken out of the amount paid (the
-- price list's prices include it, so no salon pays more). Saving is for platform owners and is in Changes with the
-- reason. Registering needs the TRN first.

alter table public.platform_settings add column vat_registered boolean not null default false;

create table public.tax_rates (
  country_code text primary key check (country_code ~ '^[A-Z]{2}$'),
  rate_bps int not null check (rate_bps between 0 and 3000),
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now()
);
comment on table public.tax_rates is
  'VAT per country for Saloqo''s own invoices (console Part 2.3): the salon''s country picks the rate; none = 0%.';
alter table public.tax_rates enable row level security;
-- No policies: read and written through tax_settings() / admin_tax() / admin_set_tax().
revoke all on table public.tax_rates from public, anon, authenticated;
-- The UAE's 5%, used only once registered.
insert into public.tax_rates (country_code, rate_bps) values ('AE', 500);

-- What invoices and the console read.
create function public.tax_settings() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'vat_registered', s.vat_registered,
    'trn', nullif(s.company_trn, ''),
    'rates', coalesce((select jsonb_agg(jsonb_build_object('country_code', r.country_code, 'rate_bps', r.rate_bps)
                                        order by r.country_code) from tax_rates r), '[]'::jsonb))
  from platform_settings s where s.id;
$$;

-- The VAT rate for a salon's invoice: its country's while registered (0 with no rate set), null while not.
create function public.plan_tax_rate(p_business uuid) returns int
language sql stable security definer set search_path = public as $$
  select case when s.vat_registered then coalesce((select r.rate_bps from tax_rates r where r.country_code = b.country_code), 0) end
  from platform_settings s cross join businesses b
  where s.id and b.id = p_business;
$$;

create function public.admin_tax() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return public.tax_settings();
end;
$$;

-- p_rates: [{"country_code": "AE", "rate_bps": 500}, …], the whole list (a country left out has no rate).
create function public.admin_set_tax(p_registered boolean, p_rates jsonb, p_reason text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_before jsonb;
  v_after jsonb;
  v_rates jsonb := '[]';
  r jsonb;
  v_country text;
  v_rate int;
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_registered is null or p_rates is null or jsonb_typeof(p_rates) <> 'array' then
    raise exception 'invalid_setting' using errcode = '22023';
  end if;
  if v_reason is null or char_length(v_reason) < 3 then
    raise exception 'reason_required' using errcode = '22023';
  end if;
  if char_length(v_reason) > 300 then
    raise exception 'invalid_setting' using errcode = '22023';
  end if;
  if p_registered and coalesce((select company_trn from platform_settings where id), '') = '' then
    raise exception 'vat_trn_required' using errcode = '22023';
  end if;
  for r in select * from jsonb_array_elements(p_rates) loop
    begin
      v_country := upper(btrim(r ->> 'country_code'));
      v_rate := (r ->> 'rate_bps')::int;
    exception when others then
      raise exception 'invalid_tax_rate' using errcode = '22023';
    end;
    if v_country is null or v_country !~ '^[A-Z]{2}$' or v_rate is null or v_rate not between 0 and 3000
       or v_rates @> jsonb_build_array(jsonb_build_object('country_code', v_country)) then
      raise exception 'invalid_tax_rate' using errcode = '22023';
    end if;
    v_rates := v_rates || jsonb_build_array(jsonb_build_object('country_code', v_country, 'rate_bps', v_rate));
  end loop;

  perform pg_advisory_xact_lock(hashtext('tax_settings'));
  v_before := public.tax_settings();
  update platform_settings set vat_registered = p_registered where id and vat_registered is distinct from p_registered;
  delete from tax_rates t
  where not exists (select 1 from jsonb_array_elements(v_rates) x where x ->> 'country_code' = t.country_code);
  insert into tax_rates (country_code, rate_bps, updated_by)
  select x ->> 'country_code', (x ->> 'rate_bps')::int, auth.uid() from jsonb_array_elements(v_rates) x
  on conflict (country_code) do update set rate_bps = excluded.rate_bps, updated_by = excluded.updated_by, updated_at = now()
    where tax_rates.rate_bps is distinct from excluded.rate_bps;
  v_after := public.tax_settings();
  if v_after is distinct from v_before then
    perform public.platform_audit_write('settings:tax', null, null, v_before, v_after || jsonb_build_object('reason', v_reason));
  end if;
  return v_after;
end;
$$;

revoke execute on function public.tax_settings(), public.plan_tax_rate(uuid), public.admin_tax(),
  public.admin_set_tax(boolean, jsonb, text) from public, anon, authenticated;
grant execute on function public.admin_tax(), public.admin_set_tax(boolean, jsonb, text) to authenticated;
