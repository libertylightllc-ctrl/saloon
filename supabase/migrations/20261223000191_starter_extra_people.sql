-- Starter can grow past 5 people (owner, 23 Dec 2026): a branch on Starter pays for up to 5 people who sign in, then
-- USD 2.99 a month for each person more (1.99 on the lower list), with the usual 10% and 20% off for 6 and 12 months.
-- Advanced stays at up to 5 people a branch, Team as it was. Every branch is still on the same plan.
--
-- Only new rows in the price list and one small change in each of three functions. No old row is touched: a period already paid keeps
-- its price, and salons that were paying before the plans keep their old price.
-- (Number 191, dated 23 Dec: it goes live before 188-190, which are dated 24 Dec.)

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

-- 1. The price of each person above 5. The branch price stays what the list has today. The newest row counts, so the
--    rows of 22 Dec stay as history. The total (plan_total) already adds the person price above the included people.
insert into public.plan_list_prices (price_list, plan, months, branch_minor, person_minor, included_people, reason)
select c.price_list, c.plan, c.months, c.branch_minor, x.person_minor, c.included_people, 'Starter: each person above 5, 23 Dec 2026'
from public.current_plan_prices() c
join (values ('standard', 3, 897), ('standard', 6, 1615), ('standard', 12, 2870),
             ('lower',    3, 597), ('lower',    6, 1075), ('lower',    12, 1910)) x (price_list, months, person_minor)
  on x.price_list = c.price_list and x.months = c.months
where c.plan = 'starter'
order by c.price_list desc, c.months;

-- 2. Choosing a plan: only Advanced is refused to a salon with a branch above 5 people.
select pg_temp.patch('public.plan_choice(uuid, text, int)',
  $o$      when p_plan in ('starter', 'advanced')
           and exists$o$,
  $n$      when p_plan = 'advanced'
           and exists$n$);

-- 3. A new login: the 6th person at a branch is refused on Advanced only. On Starter they come in, and are in the price
--    from the next payment, as the 11th person on Team is.
select pg_temp.patch('public.gate_people()',
  $o$  if v_plan in ('starter', 'advanced') and exists ($o$,
  $n$  if v_plan = 'advanced' and exists ($n$);

-- 4. The card payment's own note of how many people were extra (Starter: above 5, also at a branch of 6 or more).
select pg_temp.patch('public.card_checkout_start(uuid, integer, text)',
  $o$when bp.people > 5 then 10 else 5 end$o$,
  $n$when p_plan = 'team' and bp.people > 5 then 10 else 5 end$n$);
