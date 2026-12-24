-- The pilot form takes pet grooming salons too (25 Dec 2026). Only the list of allowed types grows by one word: no row
-- changes, and applications already in keep their type.
alter table public.pilot_applications drop constraint pilot_applications_salon_type_check;
alter table public.pilot_applications add constraint pilot_applications_salon_type_check
  check (salon_type in ('barber', 'ladies', 'unisex', 'spa', 'beauty', 'pets'));
