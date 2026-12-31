-- The price for the visitor's own country (owner, 1 Jan 2027). The database takes the country from the connection itself
-- (Cloudflare, in front of Supabase, writes it on every request and replaces anything a visitor sends under that name).
-- No parameter, link or setting asks for the price of another country. The country is neither saved nor logged here.
-- This file only adds: price_list() stays as it is until file 250, when the website and the app no longer ask it.

-- The country of this connection, two letters; null when it is unknown (also "XX", and "T1" for the Tor network).
create function public.request_country() returns text
language sql stable set search_path = public as $$
  select nullif(nullif(substring(upper(nullif(current_setting('request.headers', true), '')::json ->> 'cf-ipcountry')
                                 from '^[A-Z]{2}$'), 'XX'), 'T1');
$$;
revoke execute on function public.request_country() from public, anon, authenticated;

-- What a visitor may read about prices: one country's plans.
--   public_prices()      the price for this connection's country; the standard one when it is unknown.
--   public_prices('GB')  sign-up, for the country chosen there: the standard price when that country has it. Otherwise its
--                        price only when the connection is from that same country; if not, no price ("plans" is null), and
--                        the page says that the price shows before paying.
-- "known": whether the country of the connection could be told, never which.
create function public.public_prices(p_country text default null) returns jsonb
language sql stable security definer set search_path = public as $$
  with v as (
    select public.request_country() as here, upper(nullif(btrim(p_country), '')) as chosen
  ), l as (
    select v.here, case
      when coalesce(v.chosen, v.here) is null then 'standard'
      when not exists (select 1 from public.current_lower_countries() c where c.country_code = coalesce(v.chosen, v.here)) then 'standard'
      when v.here = coalesce(v.chosen, v.here) then 'lower'
    end as list
    from v
  )
  select jsonb_build_object(
    'known', l.here is not null,
    'included_people', s.included_people,
    'public_free_days', s.public_free_days,
    'new_plans', s.new_plans_on,
    'plans', (select jsonb_agg(jsonb_build_object('plan', c.plan, 'months', c.months, 'branch_minor', c.branch_minor,
                                                  'person_minor', c.person_minor, 'included_people', c.included_people)
                               order by c.plan, c.months)
              from public.current_plan_prices() c where c.price_list = l.list),
    -- The one price from before the plans: only while the plans are not on sale. With the plans on it is always empty.
    'prices', coalesce((select jsonb_agg(jsonb_build_object('currency', c.currency, 'months', c.months,
                                                            'branch_minor', c.branch_minor, 'login_minor', c.login_minor)
                                         order by c.months)
                        from public.current_prices() c where c.currency = 'USD' and not s.new_plans_on), '[]'::jsonb))
  from public.platform_settings s cross join l where s.id;
$$;
comment on function public.public_prices(text) is
  'One country''s prices, for the website and sign-up. The country comes from the connection (request_country).';
revoke execute on function public.public_prices(text) from public;
grant execute on function public.public_prices(text) to anon, authenticated, service_role;

-- The whole list, as price_list() gives it today, for Saloqo's own server functions only (the help assistant).
create function public.price_list_full() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'included_people', s.included_people,
    'public_free_days', s.public_free_days,
    'new_plans', s.new_plans_on,
    'plans', (select jsonb_agg(jsonb_build_object('list', c.price_list, 'plan', c.plan, 'months', c.months, 'branch_minor', c.branch_minor,
                                                  'person_minor', c.person_minor, 'included_people', c.included_people)
                               order by c.price_list, c.plan, c.months)
              from public.current_plan_prices() c where c.price_list <> 'existing'),
    'lower_countries', (select jsonb_agg(c.country_code order by c.country_code) from public.current_lower_countries() c),
    'prices', coalesce((select jsonb_agg(jsonb_build_object('currency', c.currency, 'months', c.months,
                                           'branch_minor', c.branch_minor, 'login_minor', c.login_minor)
                                         order by c.currency, c.months)
                        from public.current_prices() c), '[]'::jsonb))
  from public.platform_settings s where s.id;
$$;
revoke execute on function public.price_list_full() from public, anon, authenticated;
grant execute on function public.price_list_full() to service_role;
