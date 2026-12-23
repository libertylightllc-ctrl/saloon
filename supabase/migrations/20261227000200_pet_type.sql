-- Release 6A, Pet Grooming Salon (owner, 23 Dec 2026), file 1 of 5: the fifth salon type. On its own, because Postgres
-- can't use a new value in the same step that adds it. The app doesn't offer it until its screens are live.
alter type public.salon_mode add value if not exists 'pets';
