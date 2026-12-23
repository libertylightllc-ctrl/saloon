-- Release 4, Home Service: a separate small file for the app, after 192–195 (their approved text is unchanged).
-- Phones that are signed in to the salon hear that a home visit, an area, an address or cash with a stylist changed, and
-- read it again: On My Way on the stylist's phone shows at the front desk within a second or two. As for every other
-- table, only the table's name is announced, never what changed.
create trigger service_areas_broadcast after insert or update or delete on public.service_areas
  for each row execute function public.broadcast_change('branch');
create trigger home_visits_broadcast after insert or update or delete on public.home_visits
  for each row execute function public.broadcast_change('branch');
create trigger stylist_cash_broadcast after insert or update or delete on public.stylist_cash
  for each row execute function public.broadcast_change('branch');
create trigger customer_addresses_broadcast after insert or update or delete on public.customer_addresses
  for each row execute function public.broadcast_change('business');
