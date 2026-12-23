-- Release 4, Home Service, part 1 of 4: the travel fee is a line of its own on a sale. Alone in its migration, because
-- Postgres only lets a new kind be used once it is saved.
alter type public.sale_line_kind add value if not exists 'travel_fee';
