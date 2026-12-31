-- The public price answer is closed (owner, 1 Jan 2027). price_list() gave every price and the list of countries to anybody.
-- From now on it gives what public_prices() gives (249): the price for the country of the connection, and no country.
-- It keeps its old shape, so a page that was opened before the change still shows its visitor's own price and never an
-- error. The old page looks for two lists and a list of countries: both lists hold the same own price, and the list of
-- countries is empty. Our own server functions read price_list_full().
create or replace function public.price_list() returns jsonb
language sql stable security definer set search_path = public as $$
  select (o.own - 'known') || jsonb_build_object(
    'plans', (select jsonb_agg(p.row || jsonb_build_object('list', l.name))
              from jsonb_array_elements(nullif(o.own -> 'plans', 'null'::jsonb)) as p(row), (values ('standard'), ('lower')) as l(name)),
    'lower_countries', '[]'::jsonb)
  from (select public.public_prices() as own) o;
$$;
