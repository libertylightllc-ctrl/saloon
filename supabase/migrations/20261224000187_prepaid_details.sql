-- Prepaid clarity, part 1 of 3 (owner's brief of 22 Dec and answers of 23 Dec 2026): what is stored.
-- * Terms on packages, like those on memberships; each sold package keeps the terms it was sold with.
-- * Gift cards: a private link, from / to / message, and a last day when the owner turned expiry on. Cards already sold
--   get a link and never expire.
-- * The last purchase of each customer, which keeps points alive now that only a service done counts as a visit.
-- Nothing changes for a salon that uses none of these.

-- Changes a few lines of long functions that are already live: (function, old text, new text, old, new, ...). It stops the
-- migration if an old text is not there exactly once, so the change is seen here line by line and never made to a
-- different version.
create or replace function pg_temp.patch(p_fn text, variadic p_edits text[]) returns void language plpgsql as $patch$
declare
  v_def text := pg_get_functiondef(p_fn::regprocedure);
  v_times int;
begin
  for i in 1 .. array_length(p_edits, 1) by 2 loop
    v_times := (length(v_def) - length(replace(v_def, p_edits[i], ''))) / length(p_edits[i]);
    if v_times <> 1 then
      raise exception 'patch: % has the text % times: %', p_fn, v_times, left(p_edits[i], 80);
    end if;
    v_def := replace(v_def, p_edits[i], p_edits[i + 1]);
  end loop;
  execute v_def;
end;
$patch$;

-- ── Packages: terms ─────────────────────────────────────────────────────────────────────────────────────────────────
alter table public.packages add column terms text check (length(terms) between 1 and 200);
alter table public.customer_packages add column terms text;

select pg_temp.patch('public.package_json(uuid)',
  $o$'valid_months', p.valid_months,$o$, $n$'valid_months', p.valid_months, 'terms', p.terms,$n$);
select pg_temp.patch('public.save_package(jsonb)',
  $o$  v_name text := btrim(coalesce(p ->> 'name', ''));
begin$o$, $n$  v_name text := btrim(coalesce(p ->> 'name', ''));
  v_terms text := nullif(btrim(p ->> 'terms'), '');
begin
  if length(coalesce(v_terms, '')) > 200 then
    raise exception 'invalid_rules' using errcode = '22023';
  end if;$n$,
  $o$shareable, all_branches, created_by)$o$, $n$shareable, all_branches, created_by, terms)$n$,
  $o$coalesce((p ->> 'shareable')::boolean, false), v_all, m.id)$o$,
  $n$coalesce((p ->> 'shareable')::boolean, false), v_all, m.id, v_terms)$n$,
  $o$      all_branches = v_all, updated_at = now()
    where id = v_id;$o$, $n$      all_branches = v_all, terms = v_terms, updated_at = now()
    where id = v_id;$n$);

-- ── Gift cards: link, names, message, last day ──────────────────────────────────────────────────────────────────────
alter table public.gift_cards
  -- 18 random bytes, URL-safe base64: 24 characters, as receipt and customer card links.
  add column token text not null unique default translate(encode(extensions.gen_random_bytes(18), 'base64'), '+/', '-_'),
  add column from_name text check (length(from_name) between 1 and 60),
  add column recipient_name text check (length(recipient_name) between 1 and 60),
  add column message text check (length(message) between 1 and 200),
  -- The last day it can be used; null: no end.
  add column expires_on date;

-- Codes and links replaced by "New Code And Link": the old link says it was replaced.
create table public.gift_card_links (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  gift_card_id uuid not null references public.gift_cards (id) on delete cascade,
  code text not null,
  token text not null unique,
  replaced_by uuid references public.members (id) on delete set null,
  replaced_at timestamptz not null default now()
);
create index gift_card_links_card on public.gift_card_links (gift_card_id);
alter table public.gift_card_links enable row level security;
revoke all on table public.gift_card_links from public, anon, authenticated;

-- Months a gift card lasts; null (every salon today): it never ends.
alter table public.businesses add column gift_card_months int check (gift_card_months between 1 and 120);

-- A new code is never one that was replaced.
select pg_temp.patch('public.new_gift_card_code(uuid)',
  $o$exit when not exists (select 1 from gift_cards where business_id = p_business and code = v_code);$o$,
  $n$exit when not exists (select 1 from gift_cards where business_id = p_business and code = v_code)
      and not exists (select 1 from gift_card_links where business_id = p_business and code = v_code);$n$);

-- ── The last purchase ───────────────────────────────────────────────────────────────────────────────────────────────
alter table public.customers add column last_purchase_at timestamptz;
-- Until now every purchase counted as a visit, so the last visit is the last purchase: nobody's points end sooner.
update public.customers set last_purchase_at = last_visit_at where last_visit_at is not null;

-- ── Who may do what (src/lib/permissions.ts and test 69 hold the same list) ─────────────────────────────────────────
insert into public.role_capabilities (capability, role, level) values
  -- A new code and link for a gift card sent to the wrong person.
  ('manageGiftCards', 'owner', 'yes'), ('manageGiftCards', 'manager', 'yes'),
  -- Who holds what: the Prepaid & Loyalty report. Only the owner and the accountant see the totals owed.
  ('viewPrepaid', 'owner', 'yes'), ('viewPrepaid', 'manager', 'yes'), ('viewPrepaid', 'accountant', 'yes');
