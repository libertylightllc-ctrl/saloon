-- Pricing plans, part 3 of 3 (owner's answer 10 of 22 Dec 2026): "Mark commission paid" for one person and one month, on
-- every plan, and commission by day. A month's commission is never paid twice: not here, and not in a pay run.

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

-- 1. One posted payment per person and month. A mistake is undone with a reason; the row stays.
create table public.commission_payments (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  branch_id uuid not null references public.branches (id) on delete cascade,
  employee_id uuid not null references public.employees (id) on delete cascade,
  period text not null check (period ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  amount_minor bigint not null check (amount_minor > 0),
  method public.payment_method not null check (method in ('cash', 'bank')),
  paid_on date not null,
  status text not null default 'posted' check (status in ('posted', 'reversed')),
  created_by uuid references public.members (id) on delete set null,
  created_at timestamptz not null default now(),
  reverse_reason text,
  reversed_by uuid references public.members (id) on delete set null,
  reversed_at timestamptz
);
create unique index commission_payments_once on public.commission_payments (employee_id, period) where status = 'posted';
create index commission_payments_business on public.commission_payments (business_id, period);
alter table public.commission_payments enable row level security;
revoke all on table public.commission_payments from public, anon, authenticated;
grant select on table public.commission_payments to authenticated;
-- The same readers as payslips: the owner and the accountant, and each person their own.
create policy "owner and accountant read commission payments" on public.commission_payments for select to authenticated
  using (public.has_role(business_id, array['owner', 'accountant']::public.member_role[]));
create policy "staff read their own commission payments" on public.commission_payments for select to authenticated
  using (exists (select 1 from employees e join members m on m.id = e.member_id
                 where e.id = employee_id and m.user_id = auth.uid() and m.active));
create trigger commission_payments_plan before insert or update on public.commission_payments
  for each row execute function public.gate_plan();

create function public.commission_paid(p_employee uuid, p_period text) returns bigint
language sql stable security definer set search_path = public as $$
  select coalesce((select c.amount_minor from commission_payments c
                   where c.employee_id = p_employee and c.period = p_period and c.status = 'posted'), 0)::bigint;
$$;

-- A pay run leaves out what was already paid. A run worked out before is then out of date and asks to be worked out
-- again before it can be approved (payroll_stale).
select pg_temp.patch('public.payroll_figures(uuid, text)',
  'v_comm := public.commission_for(e.id, p_period);',
  'v_comm := greatest(public.commission_for(e.id, p_period) - public.commission_paid(e.id, p_period), 0);');

-- 2. Paid: the expense and the money leave the books together.
create function public.mark_commission_paid(p_employee uuid, p_period text, p_method text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  e employees;
  m members;
  v_today date;
  v_amount bigint;
  v_id uuid;
begin
  -- Two taps at the same moment wait here for each other; so does a pay run being approved for the salon.
  select * into e from employees where id = p_employee for update;
  if e.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  m := public.require_can(e.branch_id, 'payPayroll');
  if p_method is null or p_method not in ('cash', 'bank') then
    raise exception 'invalid_payment' using errcode = '22023';
  end if;
  -- Cash comes out of the drawer: only people who work the drawer pay in cash.
  if p_method = 'cash' and public.role_level(m.role, 'countCash') is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  v_today := public.branch_today(e.branch_id);
  if coalesce(p_period, '') !~ '^\d{4}-(0[1-9]|1[0-2])$' then
    raise exception 'invalid_date' using errcode = '22023';
  end if;
  -- A month that is over, so no later sale is missed; the running month only for someone who has left.
  if p_period > to_char(v_today, 'YYYY-MM') or (p_period = to_char(v_today, 'YYYY-MM') and e.active) then
    raise exception 'month_not_over' using errcode = '22023';
  end if;
  if public.commission_paid(e.id, p_period) > 0 then
    raise exception 'commission_already_paid' using errcode = '22023';
  end if;
  perform 1 from payroll_runs r where r.business_id = e.business_id and r.period = p_period for update;
  if exists (select 1 from payroll_lines l join payroll_runs r on r.id = l.run_id
             where l.employee_id = e.id and r.period = p_period and r.status <> 'generated' and l.commission_minor > 0) then
    raise exception 'commission_in_payroll' using errcode = '22023';
  end if;
  v_amount := public.commission_for(e.id, p_period);
  if v_amount <= 0 then
    raise exception 'invalid_amount' using errcode = '22023';
  end if;
  insert into commission_payments (business_id, branch_id, employee_id, period, amount_minor, method, paid_on, created_by)
  values (e.business_id, e.branch_id, e.id, p_period, v_amount, p_method::payment_method, v_today, m.id)
  returning id into v_id;
  perform public.post_journal(e.business_id, e.branch_id, v_today, 'commission_payment', v_id,
    'Commission ' || p_period || ' — ' || e.full_name, m.id,
    jsonb_build_array(jsonb_build_object('account', 'commission_expense', 'debit', v_amount),
                      jsonb_build_object('account', public.paid_from_account(p_method::payment_method), 'credit', v_amount)));
  perform public.write_audit(e.business_id, e.branch_id, m.id, 'pay', 'commission_payment', v_id,
    'Paid ' || p_period || ' commission ' || public.fmt_money(v_amount) || ' to ' || e.full_name || ' by ' || p_method);
  return jsonb_build_object('id', v_id, 'amount_minor', v_amount, 'paid_on', v_today);
end;
$$;

create function public.undo_commission_paid(p_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare
  c commission_payments;
  m members;
  v_name text;
begin
  select * into c from commission_payments where id = p_id for update;
  if c.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  m := public.require_can(c.branch_id, 'payPayroll');
  if m.role <> 'owner' then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if c.status <> 'posted' then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  if length(btrim(coalesce(p_reason, ''))) < 3 then
    raise exception 'reason_required' using errcode = '22023';
  end if;
  select full_name into v_name from employees where id = c.employee_id;
  update commission_payments set status = 'reversed', reverse_reason = left(btrim(p_reason), 200), reversed_by = m.id, reversed_at = now()
  where id = c.id;
  perform public.post_journal(c.business_id, c.branch_id, public.branch_today(c.branch_id), 'commission_payment_reversal', c.id,
    'Undid commission ' || c.period || ' — ' || v_name, m.id,
    jsonb_build_array(jsonb_build_object('account', public.paid_from_account(c.method), 'debit', c.amount_minor),
                      jsonb_build_object('account', 'commission_expense', 'credit', c.amount_minor)));
  perform public.write_audit(c.business_id, c.branch_id, m.id, 'reverse', 'commission_payment', c.id,
    'Undid paid commission ' || c.period || ' ' || public.fmt_money(c.amount_minor) || ' for ' || v_name || ' — ' || left(btrim(p_reason), 200));
end;
$$;

-- 3. A month's commission for each person of a branch, and where it stands. A stylist sees their own line only.
create function public.commission_month(p_branch uuid, p_month text)
returns table (employee_id uuid, full_name text, active boolean, commission_minor bigint, paid_minor bigint, payment_id uuid,
               paid_on date, paid_method text, in_payroll boolean, can_pay boolean)
language plpgsql stable security definer set search_path = public as $$
declare
  m members := public.require_can(p_branch, 'viewReports');
  v_own boolean := public.role_level(m.role, 'viewReports') = 'own';
  v_pays boolean := public.role_level(m.role, 'payPayroll') is not null;
  v_this text := to_char(public.branch_today(p_branch), 'YYYY-MM');
begin
  if coalesce(p_month, '') !~ '^\d{4}-(0[1-9]|1[0-2])$' then
    raise exception 'invalid_date' using errcode = '22023';
  end if;
  return query
    select x.id, x.full_name, x.active, x.due, coalesce(c.amount_minor, 0)::bigint, c.id, c.paid_on, c.method::text, x.in_run,
           v_pays and c.id is null and not x.in_run and x.due > 0 and (p_month < v_this or (p_month = v_this and not x.active))
    from (select e.id, e.full_name, e.active, public.commission_for(e.id, p_month) as due,
                 exists (select 1 from payroll_lines l join payroll_runs r on r.id = l.run_id
                         where l.employee_id = e.id and r.period = p_month and r.status <> 'generated'
                           and l.commission_minor > 0) as in_run
          from employees e where e.branch_id = p_branch and (not v_own or e.member_id = m.id)) x
    left join commission_payments c on c.employee_id = x.id and c.period = p_month and c.status = 'posted'
    where x.due > 0 or c.id is not null
    order by x.full_name, x.id;
end;
$$;

-- 4. Sales and commission by day. The days of a month add up to commission_for: a refund takes its share back on the day
--    it is made, a returned session on the day it is returned.
create function public.commission_by_day(p_branch uuid, p_from date, p_to date)
returns table (employee_id uuid, full_name text, day date, sales_minor bigint, commission_minor bigint)
language plpgsql stable security definer set search_path = public as $$
declare
  m members := public.require_can(p_branch, 'viewReports');
  v_own boolean := public.role_level(m.role, 'viewReports') = 'own';
begin
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 92 then
    raise exception 'invalid_date' using errcode = '22023';
  end if;
  return query
    with who as (
      select e.id, e.full_name, e.business_id from employees e where e.branch_id = p_branch and (not v_own or e.member_id = m.id)
    ),
    moves as (
      select w.id, s.business_date as d, sl.net_minor::numeric as sold, sl.commission_minor::numeric as comm
      from who w join sale_lines sl on sl.employee_id = w.id join sales s on s.id = sl.sale_id and s.business_id = w.business_id
      where s.business_date between p_from and p_to
      union all
      select w.id, r.business_date, 0, -round(c.comm::numeric * (r.amount_minor - r.tip_minor) / nullif(s.total_minor - s.tip_minor, 0))
      from who w join refunds r on r.business_id = w.business_id and r.business_date between p_from and p_to
        and r.customer_package_id is null and r.membership_period_id is null
      join sales s on s.id = r.sale_id
      cross join lateral (select sum(sl.commission_minor) as comm from sale_lines sl
                          where sl.sale_id = s.id and sl.employee_id = w.id
                            and sl.kind not in ('package_use', 'membership_use')) c
      where c.comm is not null
      union all
      select w.id, sl.returned_on, 0, -sl.commission_minor
      from who w join sale_lines sl on sl.employee_id = w.id join sales s on s.id = sl.sale_id and s.business_id = w.business_id
      where sl.returned_on between p_from and p_to
    )
    select w.id, w.full_name, mv.d, sum(mv.sold)::bigint, coalesce(sum(mv.comm), 0)::bigint
    from moves mv join who w on w.id = mv.id
    group by w.id, w.full_name, mv.d
    having sum(mv.sold) <> 0 or coalesce(sum(mv.comm), 0) <> 0
    order by mv.d desc, w.full_name, w.id;
end;
$$;

-- 5. The owner's data copy has the new rows, and a deleted salon's go with it.
select pg_temp.patch('public.export_files()',
  $old$('payroll_adjustments', null, null, 'id'),$old$,
  $new$('payroll_adjustments', null, null, 'id'), ('commission_payments', null, null, 'id'),$new$);
select pg_temp.patch('public.purge_salon(uuid)',
  $old$  delete from payroll_lines where business_id = b.id;$old$,
  $new$  delete from payroll_lines where business_id = b.id;
  delete from commission_payments where business_id = b.id;$new$);

revoke execute on function public.commission_paid(uuid, text), public.mark_commission_paid(uuid, text, text),
  public.undo_commission_paid(uuid, text), public.commission_month(uuid, text), public.commission_by_day(uuid, date, date)
  from public, anon, authenticated;
grant execute on function public.mark_commission_paid(uuid, text, text), public.undo_commission_paid(uuid, text),
  public.commission_month(uuid, text), public.commission_by_day(uuid, date, date) to authenticated;
