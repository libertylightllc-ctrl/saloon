begin;
set local transaction_timeout = '75s';
set local statement_timeout = '30s';
set local lock_timeout = '1s';
create temp table _c as select ''::text t, array['x'] c;
create function pg_temp.pic() returns table(tbl text, h text) language plpgsql as $p$
declare r record; begin
  for r in select c.relname, coalesce((select x.c from pg_temp._c x where x.t=c.relname), '{}') as c from pg_class c where c.relnamespace='public'::regnamespace and c.relkind in ('r','p') loop
    tbl := r.relname;
    execute format('select count(*) || '':'' || coalesce(md5(string_agg(x, '','' order by x)), '''') from (select md5((to_jsonb(t) - %L::text[])::text) x from public.%I t) y', r.c, r.relname) into h;
    return next;
  end loop; end $p$;
create function pg_temp.fns() returns table(k text, n text, src text, rights text) language sql as $p$
  select p.oid::regprocedure::text, p.proname::text, md5(p.prosrc), p.prosecdef || coalesce((select string_agg(x, ',' order by x) from unnest(p.proacl::text[]) x), '') from pg_proc p where p.pronamespace='public'::regnamespace $p$;
create function pg_temp.may(p text) returns table(n text) language sql as $p$ select distinct p2.proname::text from pg_proc p2 where p2.pronamespace='public'::regnamespace and has_function_privilege(p, p2.oid, 'execute') $p$;
create function pg_temp.roles() returns table(k text, v text) language sql as $p$ select r.rolname::text, to_jsonb(r)::text || coalesce((select string_agg(m.roleid::regrole::text, ',' order by m.roleid::regrole::text) from pg_auth_members m where m.member = r.oid), '') from pg_roles r $p$;
create function pg_temp.pols() returns table(k text, v text) language sql as $p$ select schemaname||'/'||tablename||'/'||policyname, concat(cmd,roles::text,qual,with_check,permissive) from pg_policies $p$;
create function pg_temp.trgs() returns table(k text, v text) language sql as $p$ select t.tgname::text||' on '||t.tgrelid::regclass, pg_get_triggerdef(t.oid) from pg_trigger t join pg_class c on c.oid=t.tgrelid where c.relnamespace='public'::regnamespace and not tgisinternal $p$;
create function pg_temp.misc() returns table(k text, v text) language sql as $p$
  select 'sign-ins', (select count(*)||md5(coalesce(string_agg(to_jsonb(u)::text, ',' order by u.id), '')) from auth.users u) union all
  select 'stored files', (select count(*)||md5(coalesce(string_agg(to_jsonb(u)::text, ',' order by u.id), '')) from storage.objects u) union all
  select 'web requests waiting', (select count(*)::text from net.http_request_queue) $p$;
create function pg_temp.job_live() returns jsonb language plpgsql as $p$ begin
  if (select string_agg(column_name, ' ') from (select unnest(proargnames[2:]) column_name from pg_proc where oid='public.take_booking_reminders(int)'::regprocedure) x) not like '%salon' then raise exception 'NOTHING SAVED, the reminder has no salon name'; end if;
  return jsonb_build_object('reminders waiting now', (select count(*) from public.booking_reminders_due()));
end $p$;
create temp table _a as select * from pg_temp.pic(); create temp table _f as select * from pg_temp.fns(); create temp table _r as select * from pg_temp.roles();
create temp table _p as select * from pg_temp.pols(); create temp table _t as select * from pg_temp.trgs(); create temp table _m as select * from pg_temp.misc();
create temp table _af as select to_jsonb(t) x from advanced_features t;
create function pg_temp.acl() returns table(k text, v text) language sql as $p$ select c.relname::text, c.relrowsecurity::text||coalesce((select string_agg(x, ',' order by x) from unnest(c.relacl::text[]) x), '')||coalesce((select string_agg(a.attname||a.attacl::text, ',' order by a.attname) from pg_attribute a where a.attrelid=c.oid and a.attacl is not null), '') from pg_class c where c.relnamespace='public'::regnamespace and c.relkind in ('r','p','v') $p$;
create temp table _ac as select * from pg_temp.acl();
create temp table _an as select n, 'anon' w from pg_temp.may('anon') union all select n, 'authenticated' from pg_temp.may('authenticated');
create temp table _j as select jobid, jobname, schedule, command, active from cron.job;
create function pg_temp.rc(j jsonb) returns text language sql as $p$ select regexp_replace(regexp_replace((j #- '{sale,branches}')::text, '"id": "[0-9a-f-]{36}",? ?', '', 'g'), '"option_of": null,? ?', '', 'g') $p$;
create temp table _sim (w text, v jsonb);
create function pg_temp.clean(j jsonb) returns jsonb language sql as $$
  select jsonb_strip_nulls(regexp_replace((j - array['id','entry_id','booking_token','receipt_token','for_pets','bather_any','groomer_any','tip_bather_minor'])::text, '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}', '#', 'g')::jsonb) $$;
create function pg_temp.sim() returns jsonb language plpgsql as $sim$
declare
  v_br uuid := '@BR@'; v_biz uuid := '@BIZ@';
  v_a uuid; v_c uuid; v_s1 uuid; v_s2 uuid; r jsonb; v_out jsonb; v_msg text; v_lines jsonb; v_old text := current_setting('request.jwt.claims', true);
begin
  begin
    perform set_config('request.jwt.claims', '{"sub":"@USER@","role":"authenticated"}', true);
    select id into v_c from customers where business_id = v_biz and merged_into is null and deleted_at is null order by created_at, id limit 1;
    v_a := create_appointment(jsonb_build_object('branch_id', v_br, 'kind', 'booking', 'customer_id', v_c, 'deposit_minor', 1000, 'deposit_method', 'cash',
      'scheduled_at', ((branch_today(v_br) + 1)::text || ' 11:00')::timestamp at time zone 'Asia/Dubai', 'service_ids', jsonb_build_array('@SV1@', '@SV2@')));
    v_out := jsonb_build_object('booking', (select pg_temp.clean(to_jsonb(x)) from appointments x where id = v_a),
      'booking services', (select jsonb_agg(pg_temp.clean(to_jsonb(x)) order by name_snapshot) from appointment_services x where appointment_id = v_a));
    v_lines := '[{"kind":"service","service_id":"@SV1@","qty":1},{"kind":"service","service_id":"@SV2@","qty":1}]';
    r := create_sale(jsonb_build_object('branch_id', v_br, 'client_ref', 'dry-1', 'lines', v_lines, 'payments', '[{"method":"cash","amount_minor":6000}]'::jsonb));
    v_s1 := (r ->> 'sale_id')::uuid;
    r := create_sale(jsonb_build_object('branch_id', v_br, 'client_ref', 'dry-2', 'appointment_id', v_a, 'lines', v_lines, 'payments', '[{"method":"card","amount_minor":5000}]'::jsonb));
    v_s2 := (r ->> 'sale_id')::uuid;
    v_out := v_out || jsonb_build_object(
      'sales', (select jsonb_agg(pg_temp.clean(to_jsonb(x)) order by number) from sales x where id in (v_s1, v_s2)),
      'lines', (select jsonb_agg(pg_temp.clean(to_jsonb(x)) || jsonb_build_object('of', s.client_ref) order by s.number, x.name_snapshot) from sale_lines x join sales s on s.id = x.sale_id where s.id in (v_s1, v_s2)),
      'payments', (select jsonb_agg(pg_temp.clean(to_jsonb(x)) order by amount_minor) from sale_payments x where sale_id in (v_s1, v_s2)),
      'books', (select jsonb_agg(jsonb_build_object('type', e.source_type, 'memo', e.memo, 'account', c.name, 'debit', l.debit_minor, 'credit', l.credit_minor) order by e.source_type, e.memo, c.name, l.debit_minor, l.credit_minor)
                from journal_entries e join journal_lines l on l.entry_id = e.id join accounts c on c.id = l.account_id where e.source_id in (v_a, v_s1, v_s2)),
      'booking after', (select pg_temp.clean(to_jsonb(x)) from appointments x where id = v_a),
      'activity', (select jsonb_agg(x.action || ' ' || x.summary order by x.summary) from audit_log x where x.entity_id in (v_a, v_s1, v_s2)),
      'receipts', (select jsonb_agg(pg_temp.rc(public.public_receipt(x.receipt_token)) order by number) from sales x where id in (v_s1, v_s2)));
    raise exception 'undo the test';
  exception when others then
    v_msg := sqlerrm;
  end;
  perform set_config('request.jwt.claims', coalesce(v_old, ''), true);
  if v_msg <> 'undo the test' then raise exception 'the test booking or sale failed: %', v_msg; end if;
  return v_out;
end $sim$;
insert into _sim values ('before', pg_temp.sim());
create function pg_temp.sums() returns table(k text, v text) language sql as $p$
  select b.id::text, concat_ws('/', (select concat_ws(',', count(*), sum(total_minor), sum(tip_minor), sum(refunded_minor)) from sales where branch_id=b.id),
    (select concat_ws(',', count(*), sum(amount_minor), sum(tip_minor)) from refunds where branch_id=b.id), (select concat_ws(',', count(*), sum(amount_minor)) from tip_payouts where branch_id=b.id),
    (select concat_ws(',', count(*), sum(expected_cash_minor), sum(counted_cash_minor), sum(variance_minor)) from cash_closings where branch_id=b.id), public.drawer_cash_on(b.id, public.branch_today(b.id))) from branches b $p$;
create temp table _su as select * from pg_temp.sums();
set local statement_timeout = '10s';
do $busy$ begin
  if (select max(version) from supabase_migrations.schema_migrations) <> '20261231000244' then raise exception 'not the start expected'; end if;
  if exists (select 1 from pg_locks l join pg_class c on c.oid=l.relation where c.relnamespace='public'::regnamespace and l.pid <> pg_backend_pid()) then raise exception 'SOMEONE IS USING A TABLE: nothing started'; end if;
end $busy$;
create temp table _clock as select clock_timestamp() as t0;

-- Short small fixes (owner, 29 Dec 2026). No table, no column and no saved record changes: only three functions.
-- 1. Home's low and out-of-stock names stand in a fixed order: the quantity, then the name.
-- 2. The reminder a customer asked for has the salon's name as its title.
-- 3. "Wrong Address?": an address put right by the correct-email function is not counted as confirmed.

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

-- ── 1. Stock names on Home ──────────────────────────────────────────────────────────────────────────────────────────
select pg_temp.patch('public.dashboard_today(uuid)',
  $o$jsonb_agg(x.name order by x.qty) filter (where x.state = 'low')$o$, $n$jsonb_agg(x.name order by x.qty, x.name) filter (where x.state = 'low')$n$,
  $o$jsonb_agg(x.name order by x.qty) filter (where x.state = 'out')$o$, $n$jsonb_agg(x.name order by x.qty, x.name) filter (where x.state = 'out')$n$);

-- ── 2. The reminder's title ─────────────────────────────────────────────────────────────────────────────────────────
-- As in file 241, with the salon's name beside each reminder. An older sender does not read it and works as before.
drop function public.take_booking_reminders(int);
create function public.take_booking_reminders(p_limit int default 100)
returns table (id uuid, kind text, start_at timestamptz, timezone text, token text, language text, web jsonb, ttl int, salon text)
language sql volatile security definer set search_path = public as $$
  with picked as materialized (
    select p.id from booking_push p where p.id in (select d.id from public.booking_reminders_due() d)
    order by p.next_try_at nulls first, p.created_at limit greatest(p_limit, 1) for update skip locked
  ), due as materialized (
    select d.* from public.booking_reminders_due() d join picked on picked.id = d.id
  ), taken as (
    update booking_push p
    set tries = case when p.tries >= 4 then 1 else p.tries + 1 end, next_try_at = now() + interval '2 minutes'
    from due d where p.id = d.id
    returning p.id, d.kind, d.start_at, d.tz, d.token, p.language, p.endpoint, p.p256dh, p.auth, p.business_id
  )
  select t.id, t.kind, t.start_at, t.tz, t.token, t.language, jsonb_build_object('endpoint', t.endpoint, 'p256dh', t.p256dh, 'auth', t.auth),
         greatest(300, extract(epoch from least(t.start_at, ((now() at time zone t.tz)::date + time '21:00') at time zone t.tz) - now()))::int,
         (select b.name from businesses b where b.id = t.business_id)
  from taken t
$$;
revoke execute on function public.take_booking_reminders(int) from public, anon, authenticated;
grant execute on function public.take_booking_reminders(int) to service_role;

-- ── 3. An address put right is not a confirmed one ──────────────────────────────────────────────────────────────────
-- Changed through the links to both inboxes, the new address was waiting in "email_change" first. Any other change (Wrong
-- Address?, or by hand in Supabase) proves nothing about the inbox: the owner gets the link.
select pg_temp.patch('public.on_user_email_confirmed()',
  $o$  elsif new.email is distinct from old.email and new.email_confirmed_at is not null then$o$,
  $n$  elsif new.email is distinct from old.email and new.email_confirmed_at is not null and lower(old.email_change) = lower(new.email) then$n$);
revoke execute on function public.email_confirmed(uuid) from public, anon, authenticated;
grant execute on function public.email_confirmed(uuid) to service_role;

-- The sign-in service answers a taken address with a general error, so "Wrong Address?" asks first.
create function public.email_taken(p_email text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from auth.users where lower(email) = lower(p_email) or lower(email_change) = lower(p_email));
$$;
revoke execute on function public.email_taken(text) from public, anon, authenticated;
grant execute on function public.email_taken(text) to service_role;

create temp table _clock2 as select clock_timestamp() as t1;
create function pg_temp.err(q text) returns text language plpgsql as $p$ begin execute q; return 'ok'; exception when others then return sqlerrm; end $p$;
create function pg_temp.want(what text, got text, want text) returns void language plpgsql as $p$ begin if got is distinct from want then raise exception '%: got %, wanted %', what, got, want; end if; end $p$;
create function pg_temp.sima1() returns jsonb language plpgsql as $sim$
declare a uuid := 'd2700000-0000-4000-8000-0000000000a2'; a9 uuid := 'd2700000-0000-4000-8000-0000000000a3'; b uuid; br uuid; e1 uuid; e2 uuid; sv uuid; d date; at timestamptz; o jsonb := '{}'; v text; v_msg text; l0 text; l1 text; tk text; tk2 text; ap uuid; s1 uuid; op jsonb; n int; t text; v_old text := current_setting('request.jwt.claims', true); ow text; anon text := '{"role":"anon"}'; hc jsonb;
begin
  begin
    insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
    select x, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'dryrun-'||right(x::text,2)||'@test.invalid', now(), now(), now(), '{}', '{}' from unnest(array[a,a9]) x;
    perform set_config('request.jwt.claims', json_build_object('sub', a9, 'role', 'authenticated')::text, true);
    perform create_business('{"business_name":"Dry Run Other","owner_name":"Dry Run","mode":"gents","vat_mode":"off"}');
    ow := json_build_object('sub', a, 'role', 'authenticated')::text; perform set_config('request.jwt.claims', ow, true);
    b := (create_business('{"business_name":"Dry Run A1","owner_name":"Dry Run","mode":"gents","vat_mode":"off"}') ->> 'business_id')::uuid;
    select id into br from branches where business_id=b; d := branch_today(br)+4; at := (d::text||' 10:00')::timestamp at time zone branch_tz(br);
    update branches set opening_hours='{"days":[0,1,2,3,4,5,6]}', booking_slug='dry-run-a1', settings=settings||'{"online_booking":true}' where id=br;
    insert into employees (business_id,branch_id,full_name,role_title,commission_bps) values (b,br,'Person One','staff',1000) returning id into e1;
    insert into employees (business_id,branch_id,full_name,role_title,commission_bps) values (b,br,'Person Two','staff',1000) returning id into e2;
    insert into services (business_id,category_id,name,price_minor,duration_min,tax_category,for_pets) values (b,(select id from service_categories where business_id=b order by id limit 1),'Dry Cut',5000,30,'hair_service',false) returning id into sv;
    hc := jsonb_build_object('slug','dry-run-a1','service_ids',jsonb_build_array(sv),'employee_id',e1,'starts_at',at,'name','Dry Guest','phone','+971501580003','language','en');
    -- 1. a request nobody answers
    perform set_config('role','anon',true); perform set_config('request.jwt.claims',anon,true);
    perform pg_temp.want('no rules, nothing new on the page', (public_booking_page('dry-run-a1')->'salon' ? 'days_ahead')::text, 'false');
    select string_agg(slot,' ' order by starts_at) into l0 from public_booking_slots('dry-run-a1',d,array[sv],e1,false);
    perform pg_temp.want('10:00 is free first', (l0 like '%10:00%')::text, 'true');
    perform set_config('role','postgres',true); perform set_config('request.jwt.claims',ow,true);
    perform save_booking_rules(br,'{"min_notice_min":30,"days_ahead":60,"approve_first":true,"answer_hours":12,"waitlist_on":true}');
    perform set_config('role','anon',true); perform set_config('request.jwt.claims',anon,true);
    tk := public_book(hc)->>'token';
    perform pg_temp.want('the customer sees that it waits', public_booking(tk)->>'approval','waiting');
    select string_agg(slot,' ' order by starts_at) into l1 from public_booking_slots('dry-run-a1',d,array[sv],e1,false);
    perform pg_temp.want('its time is held', (l1 like '%10:00%')::text, 'false');
    begin perform public_book(hc||'{"phone":"+971501580004"}'); raise exception 'taken twice'; exception when others then perform pg_temp.want('nobody else gets it', sqlerrm, 'slot_taken'); end;
    perform set_config('role','postgres',true); perform set_config('request.jwt.claims','',true);
    select id into ap from appointments where booking_token=tk;
    perform pg_temp.want('nothing ends early', end_late_requests()::text,'0');
    update appointments set approval_until=now()-interval '1 minute' where id=ap;
    perform pg_temp.want('one request ends', end_late_requests()::text,'1');
    perform pg_temp.want('it ended', (select approval||'/'||status from appointments where id=ap),'timed_out/cancelled');
    perform set_config('role','anon',true); perform set_config('request.jwt.claims',anon,true);
    select string_agg(slot,' ' order by starts_at) into l1 from public_booking_slots('dry-run-a1',d,array[sv],e1,false);
    perform pg_temp.want('the free times are as before', l1, l0);
    tk2 := public_book(hc||'{"phone":"+971501580004"}')->>'token';
    perform set_config('role','postgres',true); perform set_config('request.jwt.claims',ow,true);
    select id into ap from appointments where booking_token=tk2; perform answer_booking(ap,true);
    perform pg_temp.want('booked again and confirmed', (select approval||'/'||status from appointments where id=ap),'approved/booked');
    o := o || '{"request":"held, freed, booked again"}';
    -- 2. add-ons, booked and sold
    perform save_booking_rules(br,'{"min_notice_min":30,"days_ahead":60,"approve_first":false,"waitlist_on":true}');
    perform save_service_options(sv,'[{"name":"Length","pick":"one","required":true,"items":[{"name":"Short","price_minor":0,"minutes":0},{"name":"Long","price_minor":2000,"minutes":15}]},{"name":"Extras","pick":"any","items":[{"name":"Wash","price_minor":1000,"minutes":10}]}]');
    select jsonb_agg(id) into op from service_options where business_id=b and name in ('Long','Wash');
    perform set_config('role','anon',true); perform set_config('request.jwt.claims',anon,true);
    tk := public_book(hc||jsonb_build_object('option_ids',op,'starts_at',at+interval '3 hours','phone','+971501580005'))->>'token';
    perform set_config('role','postgres',true); perform set_config('request.jwt.claims',ow,true);
    select id into ap from appointments where booking_token=tk;
    perform pg_temp.want('minutes with add-ons', (select duration_min::text from appointments where id=ap),'55');
    s1 := (create_sale(jsonb_build_object('branch_id',br,'client_ref','dry-a1','appointment_id',ap,'lines',jsonb_build_array(jsonb_build_object('kind','service','service_id',sv,'booked',true,'employee_id',e1,'option_ids',op)),'payments','[{"method":"cash","amount_minor":8000}]'::jsonb))->>'sale_id')::uuid;
    perform pg_temp.want('the sale', (select total_minor||'/'||(select count(*) from sale_lines where sale_id=s1)||'/'||(select sum(commission_minor) from sale_lines where sale_id=s1) from sales where id=s1),'8000/3/800');
    if exists (select 1 from journal_entries e join journal_lines l on l.entry_id=e.id where e.business_id=b group by e.id having sum(l.debit_minor)<>sum(l.credit_minor)) then raise exception 'an entry does not balance'; end if;
    o := o || '{"add-ons":"55 min, 80.00, books balance"}';
    -- 3. a price by person
    perform save_staff_prices(sv,jsonb_build_array(jsonb_build_object('employee_id',e2,'price_minor',6000,'duration_min',45)));
    perform pg_temp.want('price by person', (select string_agg(q.price_minor||'/'||q.minutes,' ' order by x.i) from (values (1,e1),(2,e2),(3,null::uuid)) x(i,e), lateral service_quote(sv,x.e) q),'5000/30 6000/45 5000/30');
    -- 4. the waitlist
    perform set_config('role','anon',true); perform set_config('request.jwt.claims',anon,true);
    tk := public_waitlist_join(jsonb_build_object('slug','dry-run-a1','service_ids',jsonb_build_array(sv),'option_ids',op,'day',d+1,'name','Dry Wait','phone','+971501580006'))->>'token';
    perform set_config('role','authenticated',true); perform set_config('request.jwt.claims',ow,true);
    perform pg_temp.want('the owner sees one waiting', jsonb_array_length(waitlist_open(br))::text,'1');
    -- 5. who may read and change
    foreach t in array array['booking_rules','service_option_groups','service_options','appointment_options','service_staff_prices','waitlist'] loop
      execute format('select count(*) from public.%I%s', t, '') into n; if t<>'waitlist' and n=0 then raise exception 'the owner cannot read %',t; end if;
    end loop;
    raise exception 'unreached';
  exception when others then get stacked diagnostics v_msg = message_text, v = pg_exception_context; end;
  perform set_config('role','postgres',true); perform set_config('request.jwt.claims', coalesce(v_old,''), true);
  if v_msg <> 'unreached' then raise exception 'the A-1 test failed: % %', v_msg, left(v,500); end if;
  return o || '{"price by person":"ok","waitlist":"ok"}';
end $sim$;
create function pg_temp.simjob() returns jsonb language plpgsql as $sim$
declare a uuid := 'd2700000-0000-4000-8000-0000000000b1'; b uuid; br uuid; o jsonb := '{}'; v text; v_msg text; v_old text := current_setting('request.jwt.claims', true);
begin
  begin
    insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
    values (a, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'dryrun-b1@test.invalid', now(), now(), now(), '{}', '{}');
    perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
    b := (create_business('{"business_name":"Dry Run b1","owner_name":"Dry Run","mode":"gents","vat_mode":"off"}') ->> 'business_id')::uuid; select id into br from branches where business_id=b;
    update inventory_items set active=false where business_id=b;
    with i as (insert into inventory_items (business_id,name,kind,reorder_level) select b,n,'retail',5 from unnest(array['Wax','Comb','Razor','Towel','Apron']) n returning id,name)
    insert into stock_levels (item_id,branch_id,qty) select id,br,case name when 'Razor' then 1 when 'Wax' then 2 when 'Comb' then 2 else 0 end from i on conflict (item_id,branch_id) do update set qty=excluded.qty;
    perform pg_temp.want('stock names in a fixed order', (dashboard_today(br)->'stock'->'low_items')::text||(dashboard_today(br)->'stock'->'out_items')::text, '["Razor", "Comb", "Wax"]["Apron", "Towel"]');
    perform pg_temp.want('a taken address', email_taken('DRYRUN-B1@test.invalid')||'/'||email_taken('nobody-dry@test.invalid'), 'true/false');
    perform * from take_booking_reminders(1);
    if has_function_privilege('authenticated','public.email_taken(text)','execute') or has_function_privilege('anon','public.email_taken(text)','execute') then raise exception 'anyone may ask for addresses'; end if;
    o := '{"stock names":"fixed order","taken address":"known to the server only","reminders":"ok"}';
    raise exception 'unreached';
  exception when others then get stacked diagnostics v_msg = message_text, v = pg_exception_context; end;
  perform set_config('role','postgres',true); perform set_config('request.jwt.claims', coalesce(v_old,''), true);
  if v_msg <> 'unreached' then raise exception 'the small fixes test failed: % %', v_msg, left(v,500); end if;
  return o;
end $sim$;
create function pg_temp.simpet() returns jsonb language plpgsql as $sim$
declare
  a uuid := 'd2700000-0000-4000-8000-0000000000a0'; b uuid; br uuid; g1 uuid; g2 uuid; cu uuid; sv uuid; p1 uuid; w uuid; s1 uuid; r record; o jsonb := '{}'; v text; v_msg text; v_old text := current_setting('request.jwt.claims', true); mon date;
begin
  begin
    insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
    values (a, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'dryrun-a0@test.invalid', now(), now(), now(), '{}', '{}');
    perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
    b := (create_business(jsonb_build_object('business_name', 'Dry Run Pets', 'owner_name', 'Dry Run', 'mode', 'pets', 'opening_hours', '{"days":[1,2,3,4,5,6]}'::jsonb,
      'week_hours', (select jsonb_agg(jsonb_build_object('weekday', x, 'hours', '[[540,1260]]'::jsonb)) from generate_series(1, 6) x), 'day_end_min', 0)) ->> 'business_id')::uuid;
    select id into br from branches where business_id = b;
    insert into employees (business_id, branch_id, full_name, role_title, commission_bps) values (b, br, 'Groomer', 'staff', 2000) returning id into g1;
    insert into employees (business_id, branch_id, full_name, role_title, commission_bps) values (b, br, 'Bather', 'bather', 1000) returning id into g2;
    insert into customers (business_id, name, phone) values (b, 'Dry Run Person', '+971500000078') returning id into cu;
    update services set bath_time_bps = 4000, bath_price_bps = 4000 where business_id = b and name = 'Full Groom' returning id into sv;
    p1 := save_pet(jsonb_build_object('customer_id', cu, 'name', 'Dog One', 'kind', 'dog', 'size', 'small'));
    mon := branch_today(br) + 7 - ((extract(isodow from branch_today(br))::int + 6) % 7);
    w := create_appointment(jsonb_build_object('branch_id', br, 'kind', 'booking', 'customer_id', cu, 'scheduled_at', (mon::text || ' 10:00')::timestamp at time zone 'Asia/Dubai',
      'pet_id', p1, 'service_ids', jsonb_build_array(sv), 'employee_id', g1, 'bather_id', g2));
    select string_agg(k.part || ' ' || e.full_name || ' ' || to_char(k.starts_at at time zone 'Asia/Dubai', 'HH24:MI') || ' ' || k.minutes || ' min', ', ' order by k.starts_at) into v from appointment_blocks k join employees e on e.id = k.employee_id where k.appointment_id = w;
    if v not like 'bath Bather 10:00%groom Groomer%' then raise exception 'the shared booking: %', v; end if;
    o := o || jsonb_build_object('booking', v);
    s1 := (create_sale(jsonb_build_object('branch_id', br, 'client_ref', 'dry-p1', 'appointment_id', w, 'customer_id', cu, 'tip_minor', 1001, 'tip_bather_minor', 500,
      'lines', jsonb_build_array(jsonb_build_object('kind', 'service', 'service_id', sv, 'booked', true, 'pet_id', p1, 'employee_id', g1, 'bather_id', g2)), 'payments', '[{"method":"cash","amount_minor":16001}]'::jsonb)) ->> 'sale_id')::uuid;
    select string_agg(e.full_name || ' ' || x.net_minor || ' commission ' || x.commission_minor, ', ' order by e.full_name) into v from sale_line_people x join employees e on e.id = x.employee_id where x.sale_id = s1;
    if v is distinct from 'Bather 6000 commission 600, Groomer 9000 commission 1800' then raise exception 'the shares: %', v; end if;
    o := o || jsonb_build_object('shares', v);
    select string_agg(full_name || ' ' || owed_minor, ', ' order by full_name) into v from tips_owed(br) where owed_minor <> 0;
    if v is distinct from 'Bather 500, Groomer 501' then raise exception 'the tip: %', v; end if;
    o := o || jsonb_build_object('tip', v);
    perform refund_sale(jsonb_build_object('sale_id', s1, 'amount_minor', 16001, 'method', 'cash', 'reason', 'Dry run', 'refund_tip', true));
    select string_agg(amount_minor || ' tip ' || tip_minor || ' of it the bather ' || tip_bather_minor, ', ') into v from refunds where sale_id = s1;
    if (select sum(tip_minor)||'/'||sum(tip_bather_minor) from refunds where sale_id = s1) is distinct from '1001/500' then raise exception 'the refund: %', v; end if;
    if exists (select 1 from tips_owed(br) where owed_minor <> 0) then raise exception 'a tip is still owed after the refund'; end if;
    o := o || jsonb_build_object('refund', v, 'sale after', (select status::text from sales where id = s1));
    if exists (select 1 from journal_entries e join journal_lines l on l.entry_id = e.id where e.business_id = b group by e.id having sum(l.debit_minor) <> sum(l.credit_minor)) then raise exception 'an entry does not balance'; end if;
    o := o || jsonb_build_object('books balance, entries', (select count(*) from journal_entries where business_id = b));
    raise exception 'undo the test';
  exception when others then get stacked diagnostics v_msg = message_text, v = pg_exception_context; end;
  perform set_config('request.jwt.claims', coalesce(v_old, ''), true);
  if v_msg <> 'undo the test' then raise exception 'the pet sale test failed: % %', v_msg, left(v, 500); end if;
  return o;
end $sim$;
set local statement_timeout = '11s';
do $dry$
#variable_conflict use_column
declare d text; pet jsonb; r record; n int; cv text := ''; f1 int; f2 int; f3 int; f4 int;
begin
  insert into _sim values ('after', pg_temp.sim());
  select string_agg(k || ': ' || left(((select v from _sim where w='before') -> k)::text, 250) || ' => ' || left(((select v from _sim where w='after') -> k)::text, 250), ' ## ') into d from (select jsonb_object_keys(v) as k from _sim union select jsonb_object_keys(v) from _sim) x where (select v from _sim where w='before') -> k is distinct from (select v from _sim where w='after') -> k;
  if d is not null then raise exception 'the normal booking or sales differ: %', d; end if;
  pet := pg_temp.simpet() || pg_temp.sima1() || pg_temp.job_live() || pg_temp.simjob();
  select string_agg(coalesce(a.k,b.k), ', ') into d from _su a full join pg_temp.sums() b on a.k=b.k where a.v is distinct from b.v; if d is not null then raise exception 'sales, tips or cash of a branch differ: %', d; end if;
  select string_agg(x.receipt_no, ', ') into d from sales x where x.receipt_no = '@RCPT@' having count(*) <> 1; if d is not null then raise exception '@RCPT@'; end if;
  select string_agg(coalesce(a.tbl,b.tbl), ', ') into d from _a a full join pg_temp.pic() b on a.tbl=b.tbl where a.h is distinct from b.h and not (coalesce(b.tbl,'') in ('') and b.h = '0:' and a.h is null);
  if d is not null then raise exception 'a table differs: %', d; end if;
  select string_agg(coalesce(f.k,g.k), ', ' order by 1) into d from _f f full join pg_temp.fns() g on g.k=f.k where row(f.src,f.rights) is distinct from row(g.src,g.rights) and coalesce(g.n,f.n) not in ('dashboard_today','email_taken','on_user_email_confirmed','take_booking_reminders');
  if d is not null then raise exception 'another function differs: %', d; end if;
  select string_agg(f.k, ', ') into d from _f f join pg_temp.fns() g on g.k=f.k where f.rights <> g.rights; if d is not null then raise exception 'rights of an old function differ: %', d; end if;
  select string_agg(n, ', ') into d from unnest(array['dashboard_today','on_user_email_confirmed','take_booking_reminders']) n where not exists (select 1 from _f where _f.n = n.n) or (select string_agg(src, ',' order by src) from _f where _f.n = n.n) is not distinct from (select string_agg(src, ',' order by src) from pg_temp.fns() g where g.n = n.n);
  if d is not null then raise exception 'should have changed: %', d; end if;
  select string_agg(n, ', ') into d from unnest(array['email_taken']) n where exists (select 1 from _f where _f.n = n.n) or (select count(*) from pg_temp.fns() g where g.n = n.n) <> 1; if d is not null then raise exception 'new functions: %', d; end if;
  select string_agg(f.n, ', ') into d from (select n, string_agg(rights, ' ' order by rights) r from _f group by n) f join (select n, string_agg(rights, ' ' order by rights) r from pg_temp.fns() group by n) h on h.n=f.n where f.r <> h.r; if d is not null then raise exception 'rights of an old function differ, by name: %', d; end if;
  if (select count(*) from _f f where f.n in ('dashboard_today','on_user_email_confirmed','take_booking_reminders')) <> (select count(*) from pg_temp.fns() g where g.n in ('dashboard_today','on_user_email_confirmed','take_booking_reminders')) then raise exception 'an old function is there twice'; end if;
  select string_agg(n, ', ' order by n collate "C") into d from (select n from pg_temp.may('anon') except select n from _an where w='anon') x; if coalesce(d,'') <> '' then raise exception 'a visitor may now call: %', d; end if;
  select string_agg(n, ', ' order by n collate "C") into d from (select n from pg_temp.may('authenticated') except select n from _an where w='authenticated') x; if coalesce(d,'') <> '' then raise exception 'a signed-in person may now call: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ', ') into d from _r a full join pg_temp.roles() b on a.k=b.k where a.v is distinct from b.v; if d is not null then raise exception 'a database user differs: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ', ') into d from _m a full join pg_temp.misc() b on a.k=b.k where a.v is distinct from b.v; if d is not null then raise exception 'differs: %', d; end if;
  select string_agg(coalesce(a.jobname,b.jobname), ', ') into d from _j a full join cron.job b using (jobid) where row(a.jobname,a.schedule,a.command,a.active) is distinct from row(b.jobname,b.schedule,b.command,b.active) and coalesce(b.jobname,'') not in (''); if d is not null then raise exception 'timed jobs: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ' | ' order by coalesce(a.k,b.k)) into d from _p a full join pg_temp.pols() b on a.k=b.k where a.v is distinct from b.v; 
  if d is not null then raise exception 'rules: %', d; end if;
  select string_agg(coalesce(a.k,b.k), ', ') into d from _ac a full join pg_temp.acl() b on a.k=b.k where a.v is distinct from b.v and coalesce(b.k,'') not in (''); if d is not null then raise exception 'who may read a table differs: %', d; end if;
  if has_column_privilege('authenticated','public.waitlist','token','select') then raise exception 'the private link can be read'; end if;
  select string_agg(coalesce(a.k,b.k), ', ') into d from _t a full join pg_temp.trgs() b on a.k=b.k where a.v is distinct from b.v and split_part(coalesce(b.k,''),' on ',1) not in (''); if d is not null then raise exception 'triggers: %', d; end if;
  raise exception 'DRY RUN OK, ROLLING BACK [TABLES HELD % s, of it the files % s; tables % -> % (% old rows same); functions % -> % (changed %, new %, the other % same); sign-ins %; database users % same; timed jobs % -> %; rules % -> %; triggers % -> %; branches with the same sales, tips and cash %; tests: %]',
    round(extract(epoch from clock_timestamp() - (select t0 from _clock))::numeric, 1), round(extract(epoch from (select t1 from _clock2) - (select t0 from _clock))::numeric, 1),
    (select count(*) from _a), (select count(*) from pg_temp.pic()), (select sum(split_part(h,':',1)::bigint) from _a), (select count(*) from _f), (select count(*) from pg_temp.fns()), (select count(*) from _f where n in ('dashboard_today','on_user_email_confirmed','take_booking_reminders')), array_length(array['email_taken'],1), (select count(*) from _f where n not in ('dashboard_today','on_user_email_confirmed','take_booking_reminders')),
    (select count(*) from auth.users), (select count(*) from _r), (select count(*) from _j), (select count(*) from cron.job), (select count(*) from _p), (select count(*) from pg_temp.pols()), (select count(*) from _t), (select count(*) from pg_temp.trgs()), (select count(*) from _su), pet;
end
$dry$;
rollback;
