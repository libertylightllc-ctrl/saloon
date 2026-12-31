-- Release 3.1 (the owner's brief of 20 Dec 2026, part H 31): a membership's joining fee, charged once with its first
-- month, is its own kind of sale line. On its own file, because a new enum value can't be used in the transaction that
-- adds it (as with migration 165).
alter type public.sale_line_kind add value if not exists 'joining_fee';
