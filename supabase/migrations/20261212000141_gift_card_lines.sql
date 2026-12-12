-- Gift cards (owner, 12 Dec 2026: "go" to a basic gift card in the global tax brief, test 33): a sale line can sell a
-- gift card. On its own file, because a new enum value can't be used in the transaction that adds it.
alter type public.sale_line_kind add value if not exists 'gift_card';
