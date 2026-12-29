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
