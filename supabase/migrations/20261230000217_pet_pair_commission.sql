-- Release 6B-1, file 4 of 7: commission by share. The price of a service with a bath part is split between the bather and
-- the groomer; each earns their own rate on their own part. The bather's part is rounded down, the groomer has the rest,
-- so the two always add up to the line. A line with one person is saved and counted exactly as before.
-- Changes a few lines of functions that are already live. patch: (function, old text, new text, ...), each old text there
-- exactly once. swap: the same text in several places, counted. Anything else stops the migration.
create or replace function pg_temp.swap(p_fn text, p_old text, p_new text, p_count int) returns void language plpgsql as $patch$
declare
  v_def text := pg_get_functiondef(p_fn::regprocedure);
  v_times int := (length(v_def) - length(replace(v_def, p_old, ''))) / length(p_old);
begin
  if v_times <> p_count then
    raise exception 'swap: % has the text % times: %', p_fn, v_times, left(p_old, 80);
  end if;
  execute replace(v_def, p_old, p_new);
end;
$patch$;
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

-- ── Checkout ────────────────────────────────────────────────────────────────────────────────────────────────────────
-- A line may carry bather_id (left out: the booking's bather; empty: nobody, one person did it all) and bath_bps (the
-- bath's part of the price, when a manager or the owner changes it for this sale).
select pg_temp.patch('public.create_sale(jsonb)',
$o$  v_line_appt uuid;$o$,
$n$  v_line_appt uuid;
  v_line_bather uuid;          -- Release 6B: the second person of a pet service
  v_line_share int;
  v_ap_groomer uuid;
  v_ap_bather uuid;
  v_shared boolean := false;   -- someone changed a share by hand$n$,
$o$                                      and x.employee_id not in (select e.id from employees e where e.member_id = m.id)) then$o$,
$n$                                      and not exists (select 1 from employees e where e.member_id = m.id
                                                        and e.id in (x.employee_id, x.bather_id))) then$n$,
$o$    pet_id uuid, pet_size text  -- Release 6$o$,
$n$    pet_id uuid, pet_size text,  -- Release 6
    -- Release 6B: the line's own id, and the bather's part of it.
    id uuid default gen_random_uuid(), comm_base bigint, bather uuid, bath_bps int, bath_net bigint, bath_vat bigint,
    bath_value bigint, bath_rate int, bath_commission bigint$n$,
$o$    if v_line_employee is not null
       and not exists (select 1 from employees where id = v_line_employee and branch_id = v_branch) then
      raise exception 'not_found' using errcode = 'P0002';
    end if;$o$,
$n$    -- Release 6B: a service with a bath part, at the salon: the bather of the booking, or the one named here.
    v_line_bather := null;
    v_line_share := null;
    if v_pets and hv.appointment_id is null and v_kind in ('service', 'package_use', 'membership_use', 'custom') then
      v_ap_groomer := null;
      v_ap_bather := null;
      select x.employee_id, x.bather_id into v_ap_groomer, v_ap_bather from appointments x where x.id = v_line_appt;
      if m.role = 'staff' then
        -- A sale of a shared booking keeps the booking's two people, whichever of them takes the payment.
        if v_ap_bather is not null and v_default_employee in (v_ap_groomer, v_ap_bather) then
          v_line_employee := coalesce(v_ap_groomer, v_default_employee);
        else
          v_ap_bather := null;
        end if;
      end if;
      if v_service.id is not null and v_service.bath_price_bps is not null then
        v_line_bather := case when m.role <> 'staff' and l ? 'bather_id' then nullif(l ->> 'bather_id', '')::uuid else v_ap_bather end;
        if v_line_bather is not null and not exists (select 1 from employees where id = v_line_bather and branch_id = v_branch) then
          raise exception 'not_found' using errcode = 'P0002';
        end if;
        if v_line_employee is null then
          v_line_employee := v_line_bather;   -- nobody else: the bather did it all
        end if;
        if v_line_bather = v_line_employee then
          v_line_bather := null;
        end if;
        if v_line_bather is not null then
          v_line_share := coalesce(nullif(l ->> 'bath_bps', '')::int, v_service.bath_price_bps);
          if v_line_share <> v_service.bath_price_bps then
            if m.role not in ('owner', 'manager') then
              raise exception 'manager_needed' using errcode = '42501';
            end if;
            if v_line_share not between 1 and 9999 then
              raise exception 'invalid_share' using errcode = '22023';
            end if;
            v_shared := true;
          end if;
        end if;
      end if;
    end if;
    if v_line_employee is not null
       and not exists (select 1 from employees where id = v_line_employee and branch_id = v_branch) then
      raise exception 'not_found' using errcode = 'P0002';
    end if;$n$,
$o$                             from_line, own_discount, benefit, pet_id, pet_size)
    values ($o$,
$n$                             from_line, own_discount, benefit, pet_id, pet_size, bather, bath_bps)
    values ($n$,
$o$            case when v_off_id is not null then 'membership_off' end, v_pet, v_size);$o$,
$n$            case when v_off_id is not null then 'membership_off' end, v_pet, v_size, v_line_bather, v_line_share);$n$,
$o$      update _sale_lines set commission_bps = coalesce(pl.rate, 0),$o$,
$n$      update _sale_lines set comm_base = (v_t #>> '{lines,0,amount}')::bigint
          - case when (v_t ->> 'inclusive')::boolean then (v_t #>> '{lines,0,tax}')::bigint else 0 end where idx = pl.idx;
      update _sale_lines set commission_bps = coalesce(pl.rate, 0),$n$,
$o$  from employees e where e.id = sl.employee_id and sl.kind in ('package_use', 'membership_use');$o$,
$n$  from employees e where e.id = sl.employee_id and sl.kind in ('package_use', 'membership_use');
  -- Release 6B: the bather's part, rounded down; the groomer has the rest. The line keeps the commission of both.
  update _sale_lines sl set
    bath_vat = x.vat, bath_net = x.ex + x.vat, bath_value = x.val, bath_rate = x.rate,
    bath_commission = round(x.base * x.rate::numeric / 10000)::bigint,
    commission = round((x.whole - x.base) * sl.commission_bps::numeric / 10000)::bigint + round(x.base * x.rate::numeric / 10000)::bigint
  from (select y.idx, floor((y.net - y.vat) * y.bath_bps / 10000.0)::bigint as ex, floor(y.vat * y.bath_bps / 10000.0)::bigint as vat,
               floor(y.value * y.bath_bps / 10000.0)::bigint as val, coalesce(e.commission_bps, 0) as rate, w.whole,
               floor(w.whole * y.bath_bps / 10000.0)::bigint as base
        from _sale_lines y join employees e on e.id = y.bather
        cross join lateral (select case when y.kind in ('package_use', 'membership_use') then coalesce(y.value, 0)
                                        else coalesce(y.comm_base, y.net - y.vat) end as whole) w) x
  where x.idx = sl.idx;$n$,
$o$  insert into sale_lines (sale_id, kind, service_id,$o$, $n$  insert into sale_lines (id, sale_id, kind, service_id,$n$,
$o$  select v_sale, kind, service_id, item_id, name, qty, unit_price, discount, net, vat, employee_id, commission_bps, commission,$o$,
$n$  select id, v_sale, kind, service_id, item_id, name, qty, unit_price, discount, net, vat, employee_id, commission_bps, commission,$n$,
$o$  if v_stylist_cash > 0 then
    insert into stylist_cash$o$,
$n$  insert into sale_line_shares (sale_line_id, business_id, employee_id, share_bps, net_minor, vat_minor, value_minor, commission_bps, commission_minor)
  select id, b.business_id, bather, bath_bps, bath_net, bath_vat, bath_value, bath_rate, bath_commission
  from _sale_lines where bather is not null;
  if v_shared then
    perform public.write_audit(b.business_id, v_branch, m.id, 'update', 'sale', v_sale, 'Changed the bather''s share of a service',
      null, (select jsonb_agg(jsonb_build_object('service', name, 'bather_id', bather, 'share_bps', bath_bps)) from _sale_lines where bather is not null));
  end if;
  if v_stylist_cash > 0 then
    insert into stylist_cash$n$);

-- ── Every figure per person ─────────────────────────────────────────────────────────────────────────────────────────
-- Salon totals still count a line once. A person's own figures count the service for both the bather and the groomer.
select pg_temp.swap('public.commission_for(uuid,text)', 'from sale_lines sl', 'from sale_line_people sl', 3);
select pg_temp.swap('public.commission_by_day(uuid,date,date)', 'sale_lines sl', 'sale_line_people sl', 3);
select pg_temp.swap('public.report_staff(uuid,text)', 'from sale_lines sl', 'from sale_line_people sl', 5);
select pg_temp.patch('public.payroll_changes(uuid)', 'from sale_lines sl', 'from sale_line_people sl');
select pg_temp.patch('public.dashboard_today(uuid)',
$o$            from sale_lines sl join sales s on s.id = sl.sale_id
            where sl.employee_id = e.id and$o$,
$n$            from sale_line_people sl join sales s on s.id = sl.sale_id
            where sl.employee_id = e.id and$n$,
$o$(select sum(sl.qty) from sale_lines sl join sales s on s.id = sl.sale_id
         where sl.employee_id = v_me$o$, $n$(select sum(sl.qty) from sale_line_people sl join sales s on s.id = sl.sale_id
         where sl.employee_id = v_me$n$,
$o$(select sum(sl.net_minor) from sale_lines sl join sales s on s.id = sl.sale_id
         where sl.employee_id = v_me$o$, $n$(select sum(sl.net_minor) from sale_line_people sl join sales s on s.id = sl.sale_id
         where sl.employee_id = v_me$n$,
-- Busy now: the bather until the bath is done, the groomer from Start Groom.
$o$exists (select 1 from appointments ap where ap.employee_id = e.id and ap.status = 'in_progress'$o$,
$n$exists (select 1 from appointments ap where e.id = case when ap.bath_min is null or ap.groom_started_at is not null then ap.employee_id
                                                          when ap.bath_ended_at is null then ap.bather_id end and ap.status = 'in_progress'$n$);
