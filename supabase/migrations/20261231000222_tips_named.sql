-- A–Z fixes, file 1 of 6: tips have a name, and Reports and Accounting count them the same way.
-- Collected: the tips customers gave. Refunded: given back. Paid out: handed to staff. Still owed: collected less the
-- other two. A tip shared by a bather and a groomer (Release 6B) is one tip here, as in the books.
-- Changes a few lines of functions that are already live. patch: (function, old text, new text, ...), each old text there
-- exactly once. Anything else stops the migration. No old sale is changed by this file.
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

-- ── A new tip always has a name ─────────────────────────────────────────────────────────────────────────────────────
-- As today: the person named for the tip, else the person of the sale. New: when neither is known, whoever did the most on
-- the sale. When nobody is named anywhere (say a product sold with a tip), the app now asks before saving, and sends
-- tip_named to say so; an older app that does not ask can still sell, and that tip waits for its name in Cash Closing.
select pg_temp.patch('public.create_sale(jsonb)',
$o$  if v_tip_employee is not null and not exists (select 1 from employees where id = v_tip_employee and branch_id = v_branch) then$o$,
$n$  if v_tip > 0 and v_tip_employee is null then
    select x.employee_id into v_tip_employee from _sale_lines x where x.employee_id is not null
    group by x.employee_id order by sum(x.gross) desc, min(x.idx) limit 1;
    if v_tip_employee is null and coalesce((p ->> 'tip_named')::boolean, false) then
      raise exception 'tip_person_required' using errcode = '22023';
    end if;
  end if;
  if v_tip_employee is not null and not exists (select 1 from employees where id = v_tip_employee and branch_id = v_branch) then$n$);

-- Tips nobody was named for: what is left of each, and who did the most on that sale, as a suggestion.
create function public.unnamed_tips(p_branch uuid)
returns table (sale_id uuid, receipt_no text, number int, business_date date, left_minor bigint, suggested_id uuid)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_can(p_branch, 'viewClosing');
  return query
    select s.id, s.receipt_no, s.number, s.business_date, x.unpaid,
           (select q.employee_id from sale_line_people q where q.sale_id = s.id and q.employee_id is not null
            group by q.employee_id order by sum(q.net_minor) desc, q.employee_id limit 1)
    from sales s
    cross join lateral (select (s.tip_minor - coalesce((select sum(r.tip_minor) from refunds r where r.sale_id = s.id), 0))::bigint as unpaid) x
    where s.branch_id = p_branch and s.tip_minor > 0 and s.tip_employee_id is null and x.unpaid > 0
    order by s.business_date, s.number;
end;
$$;

-- When the owner gave such a tip to someone. Empty on every other sale, and on every sale before this file.
alter table public.sales add column tip_given_at timestamptz;

-- The owner gives such a tip to someone who works (or worked) at the branch; from then on Pay Out Tips can pay it. Until it
-- is paid out the owner can still give it to someone else (owner, 26 Dec 2026). A tip that had its name from the sale keeps
-- it. Only whose the tip is (tip_employee_id) and when it was given (tip_given_at) are written on the sale; its amounts,
-- lines, payments, receipt and books stay as they are. Every change is in the history, with who had it before.
create function public.name_sale_tip(p_sale uuid, p_employee uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  s sales;
  m members;
  e employees;
  v_left bigint;
  v_newer bigint;
  x uuid;
begin
  select * into s from sales where id = p_sale for update;
  if s.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  m := public.require_can(s.branch_id, 'payTips');
  if m.role <> 'owner' then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if s.tip_minor <= 0 then
    raise exception 'invalid_tip' using errcode = '22023';
  end if;
  if s.tip_employee_id is not null and s.tip_given_at is null then
    raise exception 'tip_has_name' using errcode = '22023';
  end if;
  v_left := s.tip_minor - coalesce((select sum(r.tip_minor) from refunds r where r.sale_id = s.id), 0);
  if v_left <= 0 then
    raise exception 'tip_refunded' using errcode = '22023';
  end if;
  select * into e from employees where id = p_employee and branch_id = s.branch_id and erased_at is null;
  if e.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if e.id = s.tip_employee_id then
    raise exception 'nothing_changed' using errcode = '22023';
  end if;
  -- The same lock as Pay Out Tips, always in the same order.
  for x in select z from unnest(array[s.tip_employee_id, e.id]) z where z is not null order by z loop
    perform pg_advisory_xact_lock(hashtext('tips:' || x::text));
  end loop;
  -- Paid out already? A payout pays the oldest tips first. So this one is still there while what the person is owed covers it
  -- and every tip that came to them after it.
  if s.tip_employee_id is not null and exists (select 1 from tip_payouts t where t.employee_id = s.tip_employee_id
                                               and t.branch_id = s.branch_id and t.created_at >= s.tip_given_at) then
    select coalesce(sum(p.tip_minor - coalesce((select sum(q.tip_minor) from refund_tip_people q join refunds r on r.id = q.refund_id
                                                where r.sale_id = y.id and q.tip_employee_id = p.tip_employee_id), 0)), 0) into v_newer
    from sale_tip_people p join sales y on y.id = p.sale_id
    where p.tip_employee_id = s.tip_employee_id and p.branch_id = s.branch_id and y.id <> s.id
      and coalesce(y.tip_given_at, y.created_at) > s.tip_given_at;
    if coalesce((select t.owed_minor from public.tips_owed(s.branch_id) t where t.employee_id = s.tip_employee_id), 0) < v_left + v_newer then
      raise exception 'tip_paid_out' using errcode = '22023';
    end if;
  end if;
  update sales set tip_employee_id = e.id, tip_given_at = now() where id = s.id;
  perform public.write_audit(s.business_id, s.branch_id, m.id, 'update', 'sale', s.id,
    case when s.tip_employee_id is null
         then 'Gave the unnamed tip ' || public.fmt_money(v_left) || ' of ' || coalesce(s.receipt_no, '#' || s.number) || ' to ' || e.full_name
         else 'Moved the tip ' || public.fmt_money(v_left) || ' of ' || coalesce(s.receipt_no, '#' || s.number)
              || ' from ' || (select w.full_name from employees w where w.id = s.tip_employee_id) || ' to ' || e.full_name end,
    jsonb_build_object('tip_employee_id', s.tip_employee_id), jsonb_build_object('tip_employee_id', e.id));
end;
$$;

-- ── The same meaning on every screen ────────────────────────────────────────────────────────────────────────────────
-- Reports: tips given back, next to the tips collected.
select pg_temp.patch('public.report_monthly(uuid,text)',
$o$        'tips_minor', coalesce((select sum(tip_minor) from sales where branch_id = p_branch and business_date = d::date), 0),$o$,
$n$        'tips_minor', coalesce((select sum(tip_minor) from sales where branch_id = p_branch and business_date = d::date), 0),
        'tips_refunded_minor', coalesce((select sum(tip_minor) from refunds where branch_id = p_branch and business_date = d::date), 0),$n$);

-- Accounting: how what is still owed to staff is made up, from the books' own account of tips. Every branch of the salon.
-- owed = before + collected - refunded - paid out (+ other: anything else posted there; nothing does today).
create function public.tips_account(p_business uuid, p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_tips uuid;
begin
  if not public.has_role(p_business, array['owner', 'accountant']::member_role[]) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_to < p_from then
    raise exception 'invalid_date' using errcode = '22023';
  end if;
  v_tips := public.acct(p_business, 'tips_payable');
  return (select jsonb_build_object(
      'before_minor', coalesce(sum(x.net) filter (where x.day < p_from), 0),
      'collected_minor', coalesce(sum(x.net) filter (where x.day >= p_from and x.kind = 'sale'), 0),
      'refunded_minor', coalesce(-sum(x.net) filter (where x.day >= p_from and x.kind = 'refund'), 0),
      'paid_out_minor', coalesce(-sum(x.net) filter (where x.day >= p_from and x.kind = 'tip_payout'), 0),
      'other_minor', coalesce(sum(x.net) filter (where x.day >= p_from and x.kind not in ('sale', 'refund', 'tip_payout')), 0),
      'owed_minor', coalesce(sum(x.net), 0),
      -- Of what is owed: tips nobody was named for, which Pay Out Tips cannot pay yet.
      'unnamed_minor', (select coalesce(sum(s.tip_minor - coalesce((select sum(r.tip_minor) from refunds r
                                                                    where r.sale_id = s.id and r.business_date <= p_to), 0)), 0)
                        from sales s where s.business_id = p_business and s.tip_minor > 0 and s.tip_employee_id is null
                          and s.business_date <= p_to))
    from (select e.business_date as day, e.source_type as kind, l.credit_minor - l.debit_minor as net
          from journal_lines l join journal_entries e on e.id = l.entry_id
          where l.account_id = v_tips and e.business_date <= p_to) x);
end;
$$;

revoke all on function public.unnamed_tips(uuid), public.name_sale_tip(uuid, uuid), public.tips_account(uuid, date, date) from public, anon;
grant execute on function public.unnamed_tips(uuid), public.name_sale_tip(uuid, uuid), public.tips_account(uuid, date, date) to authenticated;
