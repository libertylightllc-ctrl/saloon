-- The public price answer is closed (owner, 1 Jan 2027): price_list() holds every price and the list of countries. From now
-- on only Saloqo's own server functions read it (the help assistant). The website and the app use public_prices() (249).
-- Nothing is deleted or changed; opening it again is the one line in the way back.
revoke execute on function public.price_list() from public, anon, authenticated;
grant execute on function public.price_list() to service_role;
