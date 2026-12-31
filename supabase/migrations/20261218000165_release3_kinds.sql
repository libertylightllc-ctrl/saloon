-- Release 3 (packages, memberships, loyalty; the owner's brief of 17 Dec 2026): four new kinds of sale line. On their own
-- file, because a new enum value can't be used in the transaction that adds it.
-- * package: a package sold; membership: a month of a membership paid;
-- * package_use: a service done with a package session ("From Package"); membership_use: a membership visit.
alter type public.sale_line_kind add value if not exists 'package';
alter type public.sale_line_kind add value if not exists 'membership';
alter type public.sale_line_kind add value if not exists 'package_use';
alter type public.sale_line_kind add value if not exists 'membership_use';
