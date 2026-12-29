-- Console emails (owner, 29 Dec 2026): a platform owner writes to a salon owner from the Console. The email goes from Team Saloqo
-- <hello@saloqo.com> through the plan-alert function, at most 20 on one Dubai day, and the salon's history says what became of it:
-- handed over, delivered or came back (the mail-events function hears that from the email service). One new table and one new column;
-- nothing that is saved today changes.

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

-- ── 1. The emails ───────────────────────────────────────────────────────────────────────────────────────────────────
-- The number comes from the Console, so one press can never send twice. They go with the salon's data, and when the owner deletes
-- their account.
create table public.owner_messages (
  id uuid primary key,
  business_id uuid not null references public.businesses (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  sent_by uuid references auth.users (id) on delete set null,
  to_email text not null,
  subject text not null check (char_length(subject) between 1 and 150),
  body text not null check (char_length(body) between 1 and 5000),
  language text not null default 'en',
  created_at timestamptz not null default now(),
  state text not null default 'waiting' check (state in ('waiting', 'handed', 'delayed', 'delivered', 'spam', 'bounced', 'failed')),
  state_at timestamptz not null default now(),
  reason text,
  claimed_at timestamptz,
  tries int not null default 0
);
create index owner_messages_business_idx on public.owner_messages (business_id, created_at desc);
create index owner_messages_day_idx on public.owner_messages (created_at);
create index owner_messages_user_idx on public.owner_messages (user_id);
alter table public.owner_messages enable row level security;
revoke all on public.owner_messages from anon, authenticated;

-- An automatic email to an owner (a plan switched on, a warning) that came back is told once in the salon's history.
alter table public.owner_emails add column came_back_at timestamptz;

-- ── 2. In the Console ───────────────────────────────────────────────────────────────────────────────────────────────
-- How many went out on a Dubai day. One that the email service refused does not count.
create function public.owner_messages_sent(p_day date) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from owner_messages
  where state <> 'failed' and created_at >= p_day::timestamp at time zone 'Asia/Dubai' and created_at < (p_day + 1)::timestamp at time zone 'Asia/Dubai'
$$;

-- What the window shows: the address now, a no to marketing emails, how many are left today, and the emails sent before.
create function public.admin_owner_messages(p_business uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_user uuid;
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select m.user_id into v_user from members m where m.business_id = p_business and m.role = 'owner' order by m.created_at limit 1;
  return jsonb_build_object(
    'to', (select u.email from auth.users u where u.id = v_user and u.deleted_at is null and u.email not like '%.staff.internal'),
    'marketing_ok', coalesce((select c.granted from consents c where c.user_id = v_user and c.kind = 'marketing' order by c.created_at desc limit 1), false),
    'left', greatest(20 - public.owner_messages_sent((now() at time zone 'Asia/Dubai')::date), 0),
    'messages', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'to', x.to_email, 'subject', x.subject, 'body', x.body, 'language', x.language,
                                                              'state', x.state, 'state_at', x.state_at, 'reason', x.reason, 'created_at', x.created_at)
                                           order by x.created_at desc)
                          from (select * from owner_messages o where o.business_id = p_business order by o.created_at desc limit 50) x), '[]'));
end;
$$;

-- Send Email. The address on the screen must still be the owner's own; the same number again changes nothing.
create function public.admin_send_owner_message(p_id uuid, p_business uuid, p_to text, p_subject text, p_body text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_subject text := btrim(regexp_replace(coalesce(p_subject, ''), '\s+', ' ', 'g'));
  v_body text := btrim(coalesce(p_body, ''), E' \t\r\n');
  v_user uuid;
  v_member uuid;
  v_email text;
  v_today date := (now() at time zone 'Asia/Dubai')::date;
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_id is null or char_length(v_subject) not between 1 and 150 or char_length(v_body) not between 1 and 5000 then
    raise exception 'invalid_setting' using errcode = '22023';
  end if;
  -- One at a time, so the day's 20 are counted right.
  perform pg_advisory_xact_lock(hashtext('owner_messages'));
  if exists (select 1 from owner_messages where id = p_id and business_id = p_business) then
    return jsonb_build_object('id', p_id, 'left', greatest(20 - public.owner_messages_sent(v_today), 0));
  end if;
  if not exists (select 1 from businesses where id = p_business) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  select m.id, u.id, u.email into v_member, v_user, v_email
  from members m join auth.users u on u.id = m.user_id
  where m.business_id = p_business and m.role = 'owner' and u.deleted_at is null and u.email not like '%.staff.internal'
  order by m.created_at limit 1;
  if v_email is null or lower(v_email) <> lower(btrim(coalesce(p_to, ''))) then
    raise exception 'owner_email_changed' using errcode = '22023';
  end if;
  if public.owner_messages_sent(v_today) >= 20 then
    raise exception 'owner_messages_full' using errcode = '22023';
  end if;
  insert into owner_messages (id, business_id, user_id, sent_by, to_email, subject, body, language)
  values (p_id, p_business, v_user, auth.uid(), v_email, v_subject, v_body,
          coalesce((select s.language from member_seen s where s.member_id = v_member), 'en'));
  perform public.platform_audit_write('salon:contact', p_business, null, null, jsonb_build_object('channel', 'sent'));
  perform public.write_audit(p_business, null, null, 'message', 'owner_contact', null, 'The platform owner sent an email to the salon owner');
  -- At once; the job of every 10 minutes tries again if this call fails.
  begin
    perform public.dispatch_plan_alerts();
  exception when others then
    raise warning 'owner_messages: could not call the email sender: %', sqlerrm;
  end;
  return jsonb_build_object('id', p_id, 'left', greatest(20 - public.owner_messages_sent(v_today), 0));
end;
$$;

-- ── 3. For the email function ───────────────────────────────────────────────────────────────────────────────────────
-- Waiting, and not taken in the last 5 minutes.
create function public.owner_message_ready() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from owner_messages where state = 'waiting' and (claimed_at is null or claimed_at < now() - interval '5 minutes'))
$$;

-- Hands them over, at most four tries in one day; after that it says "not sent".
create function public.claim_owner_messages() returns table (id uuid, to_email text, subject text, body text, language text)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
begin
  update owner_messages set state = 'failed', state_at = now(), reason = coalesce(reason, 'not_reached')
  where state = 'waiting' and (created_at < now() - interval '20 hours' or tries >= 4)
    and (claimed_at is null or claimed_at < now() - interval '5 minutes');
  return query
    update owner_messages o set claimed_at = clock_timestamp(), tries = o.tries + 1
    where o.id in (select w.id from owner_messages w where w.state = 'waiting' and (w.claimed_at is null or w.claimed_at < now() - interval '5 minutes')
                   order by w.created_at limit 20 for update skip locked)
    returning o.id, o.to_email, o.subject, o.body, o.language;
end;
$$;

-- The email service took it, refused it for good, or could not be reached (then it waits for the next try).
create function public.record_owner_message(p_id uuid, p_outcome text, p_reason text default null) returns void
language sql security definer set search_path = public as $$
  update owner_messages
  set state = case when p_outcome = 'handed' then 'handed' when p_outcome = 'refused' or tries >= 4 then 'failed' else 'waiting' end,
      state_at = now(), reason = case when p_outcome = 'handed' then null else left(p_reason, 200) end
  where id = p_id and state = 'waiting'
$$;

-- What the email service tells later. A later word never turns "came back" into "delivered", in whatever order they arrive.
create function public.owner_message_event(p_id uuid, p_state text, p_at timestamptz, p_reason text default null) returns boolean
language plpgsql security definer set search_path = public as $$
declare
  v_order text[] := array['waiting', 'handed', 'delayed', 'delivered', 'spam', 'failed', 'bounced'];
  v_business uuid;
begin
  if p_state is null or p_state not in ('delayed', 'delivered', 'spam', 'failed', 'bounced') then
    raise exception 'invalid_setting' using errcode = '22023';
  end if;
  update owner_messages m
  set state = p_state, state_at = coalesce(p_at, now()), reason = left(p_reason, 200)
  where m.id = p_id and array_position(v_order, m.state) < array_position(v_order, p_state)
  returning m.business_id into v_business;
  if found then
    if p_state = 'bounced' then
      perform public.write_audit(v_business, null, null, 'message', 'owner_contact', null, 'An email from Saloqo to the salon owner came back');
    end if;
    return true;
  end if;
  -- One of the automatic emails: only a returned one is told.
  if p_state = 'bounced' then
    update owner_emails e set came_back_at = coalesce(p_at, now()) where e.id = p_id and e.came_back_at is null
    returning e.business_id into v_business;
    if found then
      if v_business is not null then
        perform public.write_audit(v_business, null, null, 'message', 'owner_contact', null, 'An email from Saloqo to the salon owner came back');
      end if;
      return true;
    end if;
  end if;
  return false;
end;
$$;

select pg_temp.patch('public.dispatch_plan_alerts()',
  $o$         and not public.console_email_ready()
$o$, $n$         and not public.console_email_ready()
         and not public.owner_message_ready()
$n$);

-- An owner who deletes their account takes these emails with them.
select pg_temp.patch('public.delete_account_data(uuid)',
  $o$  delete from platform_admins where user_id = p_user;$o$,
  $n$  delete from owner_messages where user_id = p_user;
  delete from platform_admins where user_id = p_user;$n$);

-- ── 4. Rights ───────────────────────────────────────────────────────────────────────────────────────────────────────
revoke execute on function public.owner_messages_sent(date) from public, anon, authenticated;
revoke execute on function public.owner_message_ready() from public, anon, authenticated;
revoke execute on function public.claim_owner_messages() from public, anon, authenticated;
revoke execute on function public.record_owner_message(uuid, text, text) from public, anon, authenticated;
revoke execute on function public.owner_message_event(uuid, text, timestamptz, text) from public, anon, authenticated;
grant execute on function public.claim_owner_messages() to service_role;
grant execute on function public.record_owner_message(uuid, text, text) to service_role;
grant execute on function public.owner_message_event(uuid, text, timestamptz, text) to service_role;
-- Both check for a Console login first.
revoke execute on function public.admin_owner_messages(uuid) from public, anon;
revoke execute on function public.admin_send_owner_message(uuid, uuid, text, text, text) from public, anon;
grant execute on function public.admin_owner_messages(uuid) to authenticated;
grant execute on function public.admin_send_owner_message(uuid, uuid, text, text, text) to authenticated;

-- ── 5. Gone for good after 12 months ────────────────────────────────────────────────────────────────────────────────
-- Every night at 7:50 AM Dubai time: only the emails written in the Console, with what became of them. The salon's history keeps
-- its line that an email was sent; that line never had the address, the subject or the text. Nothing else points to these emails.
select cron.schedule('owner-messages-12-months', '50 3 * * *',
  $$delete from public.owner_messages where created_at < now() - interval '12 months'$$);
