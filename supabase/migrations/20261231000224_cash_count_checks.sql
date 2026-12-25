-- A–Z fixes, file 3 of 6: safer cash counts.
-- 1. A reason must be words, in any language, not only numbers or signs.
-- 2. A count of 0 while cash is expected is always asked about.
-- 3. A third limit in Controls, "big difference" (about AED 100, in the salon's own currency): from there the drawer is
--    counted again, the difference is confirmed, and only the owner can approve the count.
-- Closings already sent in or approved stay as they are and follow the old rules: the two new columns are empty for them.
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

alter table public.cash_closings
  -- The difference reached the big limit when it was sent in: only the owner approves it.
  add column needs_owner boolean not null default false,
  -- What the first count said, when the drawer had to be counted again.
  add column first_count_minor bigint check (first_count_minor is null or first_count_minor >= 0);

-- Words, not only numbers, signs or one letter again and again: 3 letters or more, 2 of them different. Letters of every
-- language count: what is taken away first is Latin, Arabic and Hindi digits, signs, spaces and emoji.
create function public.has_words(p text) returns boolean
language sql immutable set search_path = public as $$
  select length(x.t) >= 3 and x.t <> repeat(left(x.t, 1), length(x.t))
  from (select lower(regexp_replace(coalesce(p, ''),
    '[\u0001-\u0040\u005B-\u0060\u007B-\u00BF\u00D7\u00F7\u0600-\u061F\u0640\u064B-\u065F\u0660-\u066D\u06D4\u06DD\u06DE\u06F0-\u06F9\u0964-\u0970\u2000-\u2BFF\u3000-\u303F\uFE00-\uFE0F\uFF00-\uFF20\U0001F000-\U0001FAFF]',
    '', 'g')) as t) x
$$;
revoke all on function public.has_words(text) from public, anon, authenticated;

-- ── The limit ───────────────────────────────────────────────────────────────────────────────────────────────────────
select pg_temp.patch('public.control_defaults(text)',
$o$    'cash_notify_minor', public.starter_price(2000, p_currency),  -- and this big tells the owner$o$,
$n$    'cash_notify_minor', public.starter_price(2000, p_currency),  -- and this big tells the owner
    'cash_big_minor', public.starter_price(10000, p_currency),    -- and this big: count again, confirm, the owner approves$n$);

-- ── Sending a count in ──────────────────────────────────────────────────────────────────────────────────────────────
-- empty_confirmed: "the drawer is really empty". counted_again_minor: the second count, the same as the first.
-- difference_minor: the difference shown and confirmed. The front desk with the blind count on is not told the difference
-- before the count is in, so nothing is asked of it there but the second count. first_count_minor: what the first count
-- said, when the second was another figure.
select pg_temp.patch('public.submit_cash_count(jsonb)',
$o$  v_reason_limit bigint := (public.branch_control(v_branch, 'cash_reason_minor'))::bigint;$o$,
$n$  v_reason_limit bigint := (public.branch_control(v_branch, 'cash_reason_minor'))::bigint;
  v_big_limit bigint := (public.branch_control(v_branch, 'cash_big_minor'))::bigint;
  v_big boolean := false;
  v_first bigint := nullif(p ->> 'first_count_minor', '')::bigint;$n$,
$o$    if v_counted <> v_expected and abs(v_counted - v_expected) >= v_reason_limit
       and length(coalesce(v_reason, '')) < 3 then
      raise exception 'reason_required' using errcode = '22023';
    end if;$o$,
$n$    if v_counted = 0 and v_expected > 0 and not coalesce((p ->> 'empty_confirmed')::boolean, false) then
      raise exception 'empty_drawer_check' using errcode = '22023';
    end if;
    v_big := v_counted <> v_expected and abs(v_counted - v_expected) >= v_big_limit;
    if v_counted <> v_expected and (v_big or abs(v_counted - v_expected) >= v_reason_limit)
       and not public.has_words(v_reason) then
      raise exception 'reason_required' using errcode = '22023';
    end if;
    if v_big and nullif(p ->> 'counted_again_minor', '')::bigint is distinct from v_counted then
      raise exception 'count_again' using errcode = '22023';
    end if;
    if v_big and public.cash_visible(v_branch, v_date, m.role)
       and nullif(p ->> 'difference_minor', '')::bigint is distinct from v_counted - v_expected then
      raise exception 'confirm_difference' using errcode = '22023';
    end if;
    if v_first < 0 then
      raise exception 'invalid_amount' using errcode = '22023';
    end if;$n$,
$o$    drawer_closed_confirmed = v_confirmed,
    reason = v_reason,$o$,
$n$    drawer_closed_confirmed = v_confirmed,
    needs_owner = v_big,
    first_count_minor = case when v_big and v_first is distinct from v_counted then v_first end,
    reason = v_reason,$n$,
$o$      || ', expected ' || public.fmt_money(v_expected) || ', difference ' || public.fmt_money(v_counted - v_expected));$o$,
$n$      || ', expected ' || public.fmt_money(v_expected) || ', difference ' || public.fmt_money(v_counted - v_expected)
      || coalesce(', first count ' || public.fmt_money(c.first_count_minor), ''));$n$);

-- ── Approving it ────────────────────────────────────────────────────────────────────────────────────────────────────
select pg_temp.patch('public.approve_cash_closing(uuid)',
$o$  if c.status <> 'pending_approval' then$o$,
$n$  if c.needs_owner and m.role <> 'owner' then
    raise exception 'owner_must_approve' using errcode = '42501';
  end if;
  if c.status <> 'pending_approval' then$n$);
-- Only the owner is told that such a count waits.
select pg_temp.patch('public.on_close_submitted()',
$o$    perform public.notify(new.business_id, new.branch_id, array['owner', 'manager']::member_role[], 'close_submitted',$o$,
$n$    perform public.notify(new.business_id, new.branch_id,
      case when new.needs_owner then array['owner'] else array['owner', 'manager'] end::member_role[], 'close_submitted',$n$);
-- Home: whether a count that waits is one only the owner can approve.
select pg_temp.patch('public.dashboard_today(uuid)',
$o$                                 'variance_minor', c.variance_minor) order by c.business_date)$o$,
$n$                                 'variance_minor', c.variance_minor, 'needs_owner', c.needs_owner) order by c.business_date)$n$);
