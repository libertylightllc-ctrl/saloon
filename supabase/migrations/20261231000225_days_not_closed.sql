-- A–Z fixes, file 4 of 6: one rule for the days without a cash closing, read by Home, the Summary, Cash Closing, the closing
-- report and the help assistant. Read only: no closing is made, changed or taken away.
--   sent          its count is in (waiting or approved)
--   no_cash       it had sales but no cash went in or out: there is nothing to count
--   not_needed    a Special Hours closed day without cash sales, as today
--   counted_with  a later day was closed first, so its cash was counted there (counted_with: that day)
--   open          cash went in or out and nobody counted it
-- A day with neither sales nor cash is not in the list.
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

create function public.closing_days(p_branch uuid, p_from date, p_to date)
returns table (day date, state text, counted_with date)
language sql stable security definer set search_path = public as $$
  with cash as (
    select distinct e.business_date as d from journal_entries e
    join journal_lines l on l.entry_id = e.id
     and l.account_id = public.acct((select b.business_id from branches b where b.id = p_branch), 'cash')
    where e.branch_id = p_branch and e.business_date between p_from and p_to
  ), days as (
    select c.d from cash c
    union
    select s.business_date from sales s where s.branch_id = p_branch and s.business_date between p_from and p_to
    union
    select k.business_date from cash_closings k where k.branch_id = p_branch and k.business_date between p_from and p_to and k.status <> 'draft'
  )
  select x.d, y.state, case when y.state = 'counted_with' then y.next_close end
  from days x
  cross join lateral (
    select z.next_close, case
      when exists (select 1 from cash_closings k where k.branch_id = p_branch and k.business_date = x.d and k.status <> 'draft') then 'sent'
      when x.d not in (select c.d from cash c) then 'no_cash'
      when public.no_closing_needed(p_branch, x.d) then 'not_needed'
      when z.next_close is not null then 'counted_with'
      else 'open' end as state
    from (select min(k.business_date) as next_close from cash_closings k
          where k.branch_id = p_branch and k.business_date > x.d and k.status <> 'draft') z) y
$$;
revoke all on function public.closing_days(uuid, date, date) from public, anon, authenticated;

-- ── Home ────────────────────────────────────────────────────────────────────────────────────────────────────────────
-- The same days as before, now by the shared rule.
select pg_temp.patch('public.dashboard_today(uuid)',
$o$          'unclosed_days', coalesce((select jsonb_agg(d.day order by d.day) from (
                               select distinct e.business_date as day from journal_entries e
                               join journal_lines l on l.entry_id = e.id and l.account_id = public.acct(b.business_id, 'cash')
                               where e.branch_id = p_branch and e.business_date between v_today - 7 and v_today - 1
                                 -- a day before the latest close can no longer be closed on its own
                                 and e.business_date > coalesce((select max(c.business_date) from cash_closings c
                                                                 where c.branch_id = p_branch and c.status <> 'draft'),
                                                                v_today - 8)) d
                               where not public.no_closing_needed(p_branch, d.day)), '[]'),$o$,
$n$          'unclosed_days', coalesce((select jsonb_agg(d.day order by d.day)
                                     from public.closing_days(p_branch, v_today - 7, v_today - 1) d where d.state = 'open'), '[]'),$n$,
$o$          'unclosed_older', (select jsonb_build_object('count', count(*), 'oldest', min(d.day)) from (
                               select distinct e.business_date as day from journal_entries e
                               join journal_lines l on l.entry_id = e.id and l.account_id = public.acct(b.business_id, 'cash')
                               where e.branch_id = p_branch and e.business_date < v_today - 7
                                 and e.business_date > coalesce((select max(c.business_date) from cash_closings c
                                                                 where c.branch_id = p_branch and c.status <> 'draft'),
                                                                '-infinity'::date)) d
                               where not public.no_closing_needed(p_branch, d.day))),$o$,
$n$          'unclosed_older', (select jsonb_build_object('count', count(*), 'oldest', min(d.day))
                             from public.closing_days(p_branch, coalesce((select max(c.business_date) from cash_closings c
                                                                          where c.branch_id = p_branch and c.status <> 'draft'),
                                                                         '1900-01-01'::date), v_today - 8) d
                             where d.state = 'open')),$n$);

-- ── The Summary in Reports ──────────────────────────────────────────────────────────────────────────────────────────
-- unclosed_days: only the days that can still be closed. day_notes (new): the days of the same 30 that need no closing, each
-- with why, and for a day without cash how its sales were paid.
select pg_temp.patch('public.owner_control(uuid)',
$o$    'unclosed_days', coalesce((
      select jsonb_agg(d.day order by d.day desc)
      from (select distinct e.business_date as day from journal_entries e
            join journal_lines l on l.entry_id = e.id and l.account_id = v_cash
            where e.branch_id = p_branch and e.business_date > v_today - 30 and e.business_date < v_today) d
      where not public.no_closing_needed(p_branch, d.day) and not exists (select 1 from cash_closings cc where cc.branch_id = p_branch and cc.business_date = d.day
                          and cc.status in ('pending_approval', 'approved'))), '[]'::jsonb),$o$,
$n$    'unclosed_days', coalesce((select jsonb_agg(d.day order by d.day desc)
                               from public.closing_days(p_branch, v_today - 29, v_today - 1) d where d.state = 'open'), '[]'::jsonb),
    'day_notes', coalesce((
      select jsonb_agg(jsonb_build_object('day', d.day, 'state', d.state, 'counted_with', d.counted_with)
                       || case when d.state = 'no_cash' then (
                            select jsonb_build_object(
                              'card_minor', coalesce(sum(x.card), 0), 'wallet_minor', coalesce(sum(x.wallet), 0),
                              'gift_card_minor', coalesce(sum(s.gift_card_minor), 0),
                              'deposit_minor', coalesce(sum(s.deposit_applied_minor), 0))
                            from sales s cross join lateral (
                              select sum(y.amount_minor) filter (where y.method = 'card') as card,
                                     sum(y.amount_minor) filter (where y.method = 'wallet') as wallet
                              from sale_payments y where y.sale_id = s.id) x
                            where s.branch_id = p_branch and s.business_date = d.day) else '{}'::jsonb end
                       order by d.day desc)
      from public.closing_days(p_branch, v_today - 29, v_today - 1) d where d.state in ('counted_with', 'no_cash')), '[]'::jsonb),$n$,
$o$  v_today date := public.branch_today(p_branch);
  v_cash uuid := public.acct(m.business_id, 'cash');
begin$o$,
$n$  v_today date := public.branch_today(p_branch);
begin$n$);

-- ── Cash Closing: one day, and the last 30 days ─────────────────────────────────────────────────────────────────────
select pg_temp.patch('public.closing_preview(uuid,date)',
$o$    'closed_day', coalesce((public.special_on(p_branch, v_date)).kind = 'closed', false),$o$,
$n$    'closed_day', coalesce((public.special_on(p_branch, v_date)).kind = 'closed', false),
    -- An earlier day: whether there is anything to count on it (closing_days).
    'day_state', (select d.state from public.closing_days(p_branch, v_date, v_date) d where v_date < v_today),
    'counted_with', (select d.counted_with from public.closing_days(p_branch, v_date, v_date) d where v_date < v_today),$n$);

-- Two more columns, and the earlier days without cash. status, expected and counted cash stay as they are.
drop function public.closing_history(uuid, int);
create function public.closing_history(p_branch uuid, p_days int default 30)
returns table (business_date date, status text, closing_id uuid, expected_cash_minor bigint, counted_cash_minor bigint,
               variance_minor bigint, reason text, day_state text, counted_with date)
language plpgsql stable security definer set search_path = public as $$
declare
  m members := public.require_can(p_branch, 'viewClosing');
  v_today date := public.branch_today(p_branch);
  v_cash uuid := public.acct(m.business_id, 'cash');
begin
  return query
    select d.day, coalesce(c.status, 'open'), c.id,
           coalesce(c.expected_cash_minor,
                    case when public.cash_visible(p_branch, d.day, m.role) then public.drawer_cash_on(p_branch, d.day) end),
           c.counted_cash_minor, c.variance_minor, c.reason, n.state, n.counted_with
    from (select distinct e.business_date as day from journal_entries e
          join journal_lines l on l.entry_id = e.id and l.account_id = v_cash
          where e.branch_id = p_branch and e.business_date > v_today - greatest(p_days, 1)
          union
          select cc.business_date from cash_closings cc
          where cc.branch_id = p_branch and cc.business_date > v_today - greatest(p_days, 1)
          union
          select z.day from public.closing_days(p_branch, v_today - greatest(p_days, 1) + 1, v_today - 1) z where z.state = 'no_cash') d
    left join cash_closings c on c.branch_id = p_branch and c.business_date = d.day
    left join public.closing_days(p_branch, v_today - greatest(p_days, 1) + 1, v_today - 1) n on n.day = d.day
    order by d.day desc;
end;
$$;
revoke all on function public.closing_history(uuid, int) from public, anon;
grant execute on function public.closing_history(uuid, int) to authenticated;

-- ── The closing report ──────────────────────────────────────────────────────────────────────────────────────────────
-- Two more columns: a day of the month that was not closed says why, or that nothing happened on it (day_state empty).
drop function public.report_closing(uuid, text);
create function public.report_closing(p_branch uuid, p_month text)
returns table (business_date date, status text, expected_minor bigint, counted_minor bigint, variance_minor bigint,
               taken_out_minor bigint, reason text, counted_by text, approved_by text, day_state text, counted_with date)
language plpgsql stable security definer set search_path = public as $$
declare
  m members := public.require_report(p_branch);
  b record := public.month_bounds(p_month);
begin
  return query
    select d::date, coalesce(c.status, 'open'),
           coalesce(c.expected_cash_minor, case when public.cash_visible(p_branch, d::date, m.role)
                                                then public.drawer_cash_on(p_branch, d::date) end),
           c.counted_cash_minor, c.variance_minor, coalesce(c.taken_out_minor, 0), c.reason,
           (select display_name from members where id = c.counted_by),
           (select display_name from members where id = c.approved_by),
           n.state, n.counted_with
    from generate_series(b.d_from, least(b.d_to, public.branch_today(p_branch)), interval '1 day') d
    left join cash_closings c on c.branch_id = p_branch and c.business_date = d::date
    left join public.closing_days(p_branch, b.d_from, least(b.d_to, public.branch_today(p_branch) - 1)) n on n.day = d::date
    order by d;
end;
$$;
revoke all on function public.report_closing(uuid, text) from public, anon;
grant execute on function public.report_closing(uuid, text) to authenticated;

-- ── What Help and its assistant check ───────────────────────────────────────────────────────────────────────────────
-- Yesterday was not closed: only when the same rule says it still can and should be. A day paid by card only is not.
select pg_temp.patch('public.help_setup_checks_for(uuid,text)',
$o$     and exists (select 1 from sales where branch_id = p_branch and business_date = yesterday)
     and not public.no_closing_needed(p_branch, yesterday)
     and not exists (select 1 from cash_closings where branch_id = p_branch and business_date = yesterday
                       and status <> 'draft') then$o$,
$n$     and exists (select 1 from public.closing_days(p_branch, yesterday, yesterday) d where d.state = 'open') then$n$);
