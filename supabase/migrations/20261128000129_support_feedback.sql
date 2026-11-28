-- Platform console, pending work of 28 Nov 2026 (SALOQO_CONSOLE_NEXT.md), Part 1: Support leftovers.
-- 1.4 Test conversations: a platform owner marks a conversation Test, or takes the mark off, with a reason; both are
--     in Changes. A conversation from a test salon counts as a test too. Tests are left out of "Waiting for a person"
--     (the count on the Support tab, on More and in the browser tab), the alerts (the email and the platform owners'
--     notices), the first reply time and the satisfaction score. They are still listed, marked Test.
-- 1.3 Satisfaction: when a conversation is set to Solved, the person who asked is told in their app and asked "Did this
--     solve it?" (👍 / 👎) in Help & support, until they answer or write again. Every answer is kept; a conversation's
--     last answer is the one counted. A 👎 does not reopen it by itself: they are asked what is still wrong, and
--     writing again makes it Waiting for you, as any message does.
-- 1.1 Reply on WhatsApp: each one adds the internal note "Replied on WhatsApp by <name>". WhatsApp can also be opened
--     with only the greeting (no answer typed): then nothing is added to the conversation, only the note. The console
--     is told when the person has a number but no WhatsApp OK, so it can say why there is no button.
-- 1.2 The alert email links to the conversation itself (plan-alert, with the conversation's id).
-- Nothing is deleted, and no message is changed.

-- 1. The marks.
alter table public.support_threads
  add column test boolean not null default false,
  add column test_note text check (char_length(test_note) <= 200),
  -- When it was last set to Solved: the question is about that time.
  add column solved_at timestamptz;

create function public.support_is_test(p_test boolean, p_business uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(p_test, false) or exists (select 1 from test_salons x where x.business_id = p_business and x.test)
$$;
revoke execute on function public.support_is_test(boolean, uuid) from public, anon, authenticated;

-- 2. The answers to "Did this solve it?", all kept.
create table public.support_ratings (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.support_threads (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  rating text not null check (rating in ('up', 'down')),
  created_at timestamptz not null default clock_timestamp()
);
create index support_ratings_thread on public.support_ratings (thread_id, created_at desc);
alter table public.support_ratings enable row level security;
revoke all on public.support_ratings from anon, authenticated;

-- The answer since it was last solved (asked about), and the last answer ever (counted in the score).
create function public.support_rating_since_solved(p_thread uuid) returns text
language sql stable security definer set search_path = public as $$
  select r.rating from support_ratings r join support_threads t on t.id = r.thread_id
  where r.thread_id = p_thread and t.solved_at is not null and r.created_at >= t.solved_at
  order by r.created_at desc limit 1
$$;
revoke execute on function public.support_rating_since_solved(uuid) from public, anon, authenticated;
create function public.support_last_rating(p_thread uuid) returns text
language sql stable security definer set search_path = public as $$
  select r.rating from support_ratings r where r.thread_id = p_thread order by r.created_at desc limit 1
$$;
revoke execute on function public.support_last_rating(uuid) from public, anon, authenticated;

-- 3. Set to Solved: the time is kept, and the person who asked is told (a notice and a push, as for an answer).
create or replace function public.support_stage_sync() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.stage is distinct from old.stage then
    new.stage_at := clock_timestamp();
    if new.stage = 'solved' then
      new.solved_at := clock_timestamp();
    end if;
  end if;
  new.status := case when new.stage = 'closed' then 'closed' else 'open' end;
  return new;
end;
$$;

create function public.on_support_solved() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  m members;
begin
  select * into m from members where user_id = new.user_id and active
    order by (business_id is not distinct from new.business_id) desc, created_at limit 1;
  if m.id is not null then
    insert into notifications (business_id, member_id, type, title, body, data, entity_type, entity_id)
    values (m.business_id, m.id, 'support_solved', 'Did this solve it?',
            'Saloqo support marked your question solved. Tell us with 👍 or 👎 in Help & support.',
            '{}'::jsonb, 'support', new.id);
  end if;
  return null;
end;
$$;
revoke execute on function public.on_support_solved() from public, anon, authenticated;
create trigger support_threads_solved after update of stage on public.support_threads
  for each row when (new.stage = 'solved' and old.stage is distinct from 'solved' and new.user_id is not null)
  execute function public.on_support_solved();

-- 4. 👍 / 👎, by the person who asked, while it is Solved.
create function public.support_rate(p_thread uuid, p_rating text) returns void
language plpgsql security definer set search_path = public as $$
declare
  t support_threads;
begin
  if auth.uid() is null then
    raise exception 'not_signed_in' using errcode = '28000';
  end if;
  if p_rating is null or p_rating not in ('up', 'down') then
    raise exception 'invalid_setting' using errcode = '22023';
  end if;
  select * into t from support_threads where id = p_thread;
  if t.id is null or t.user_id is distinct from auth.uid() then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if t.stage <> 'solved' then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  insert into support_ratings (thread_id, user_id, rating) values (t.id, auth.uid(), p_rating);
end;
$$;
revoke execute on function public.support_rate(uuid, text) from public, anon;
grant execute on function public.support_rate(uuid, text) to authenticated;

-- What the person asking sees: as before, with the status and whether to ask "Did this solve it?".
create or replace function public.support_thread_json(p_thread uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', t.id, 'status', t.status, 'name', t.name, 'email', t.email, 'stage', t.stage,
    'rating', public.support_rating_since_solved(t.id),
    'ask_rating', t.user_id is not null and t.stage = 'solved' and public.support_rating_since_solved(t.id) is null,
    'messages', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'author', m.author, 'body', m.body,
                                                             'created_at', m.created_at, 'channel', m.channel)
                                           order by m.created_at)
                          from support_messages m where m.thread_id = t.id), '[]'::jsonb))
  from support_threads t where t.id = p_thread
$$;

-- 5. Mark as test, or not, with a reason (in Changes).
create function public.admin_support_set_test(p_thread uuid, p_test boolean, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare
  t support_threads;
  v_reason text := left(nullif(btrim(coalesce(p_reason, '')), ''), 200);
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select * into t from support_threads where id = p_thread for update;
  if t.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if p_test is null or t.test = p_test then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  if v_reason is null or char_length(v_reason) < 3 then
    raise exception 'reason_required' using errcode = '22023';
  end if;
  update support_threads set test = p_test, test_note = v_reason where id = t.id;
  perform public.platform_audit_write('support:test', t.business_id, public.support_who(t.id),
    jsonb_build_object('test', t.test), jsonb_build_object('test', p_test, 'reason', v_reason));
end;
$$;
revoke execute on function public.admin_support_set_test(uuid, boolean, text) from public, anon;
grant execute on function public.admin_support_set_test(uuid, boolean, text) to authenticated;

-- 6. Waiting for a person, the alerts and the Overview leave tests out.
create or replace function public.admin_support_waiting() returns int
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return (select count(*)::int from support_threads t
          where t.stage = 'waiting_team' and not public.support_is_test(t.test, t.business_id));
end;
$$;

create or replace function public.on_support_waiting_team() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_who text;
  v_salon text;
  v_preview text;
begin
  if public.support_is_test(new.test, new.business_id) then
    return null;
  end if;
  select coalesce(new.name, (select mm.display_name from members mm where mm.user_id = new.user_id
                             order by (mm.business_id is not distinct from new.business_id) desc, mm.created_at limit 1)),
         (select b.name from businesses b where b.id = new.business_id),
         (select left(m.body, 120) from support_messages m where m.thread_id = new.id and m.author = 'user'
          order by m.created_at desc limit 1)
    into v_who, v_salon, v_preview;
  insert into notifications (business_id, member_id, type, title, body, data, entity_type, entity_id)
  select m.business_id, m.id, 'support_waiting', 'Support: someone is waiting for you',
         left(concat_ws(': ', concat_ws(' · ', coalesce(v_who, 'Someone'), v_salon), v_preview), 140),
         jsonb_strip_nulls(jsonb_build_object('who', coalesce(v_who, 'Someone'), 'salon', v_salon,
                                              'from', concat_ws(' · ', coalesce(v_who, 'Someone'), v_salon), 'preview', v_preview)),
         'support_console', new.id
  from platform_admins pa
  cross join lateral (select * from members mm where mm.user_id = pa.user_id and mm.active
                      order by mm.created_at limit 1) m
  where pa.user_id is distinct from auth.uid();
  perform public.dispatch_plan_alerts();
  return null;
end;
$$;

-- A test conversation is taken (so it does not wait in the queue) but not emailed.
create or replace function public.claim_support_alerts()
returns table (thread_id uuid, who text, email text, salon text, salon_code text, preview text, admin_emails text[])
language plpgsql security definer set search_path = public as $$
declare
  v_assistant boolean := coalesce((select support_assistant from platform_settings limit 1), true);
begin
  return query
  with claimed as (
    update support_threads t set alerted_at = clock_timestamp(),
      stage = case when t.stage = 'new' then 'waiting_team' else t.stage end
    where t.alerted_at is null and t.last_message_at > now() - interval '7 days'
      and (t.stage = 'waiting_team'
           or (t.stage = 'new' and (not v_assistant or t.last_message_at < now() - interval '5 minutes')))
    returning t.*
  )
  select c.id, coalesce(c.name, mm.display_name), coalesce(c.email, case when u.email not like '%.staff.internal' then u.email::text end),
         b.name, b.code,
         (select left(m.body, 500) from support_messages m where m.thread_id = c.id and m.author = 'user'
          order by m.created_at desc limit 1),
         (select array_agg(au.email::text order by au.email) from platform_admins pa join auth.users au on au.id = pa.user_id
          where au.email is not null)
  from claimed c
  left join auth.users u on u.id = c.user_id
  left join businesses b on b.id = c.business_id
  left join lateral (select * from members m2 where m2.user_id = c.user_id order by m2.created_at limit 1) mm on true
  where not public.support_is_test(c.test, c.business_id)
  order by c.last_message_at;
end;
$$;

create or replace function public.admin_support_stats() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v jsonb;
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  with threads as (
    select t.* from support_threads t where not public.support_is_test(t.test, t.business_id)
  ), waiting as (
    select * from threads where stage = 'waiting_team'
  ), recent as (
    select (select min(m.created_at) from support_messages m where m.thread_id = t.id and m.author = 'user') as asked,
           (select min(m.created_at) from support_messages m where m.thread_id = t.id and m.author = 'support') as answered
    from threads t
    where t.created_at > now() - interval '30 days'
  ), replies as (
    select extract(epoch from answered - asked) as seconds from recent where asked is not null and answered > asked
  ), rated as (
    select public.support_last_rating(t.id) as rating from threads t
    where exists (select 1 from support_ratings r where r.thread_id = t.id)
  )
  select jsonb_build_object(
    'open', (select count(*) from threads where stage in ('new', 'waiting_team', 'waiting_salon')),
    'waiting', (select count(*) from waiting),
    'oldest_waiting_at', (select min(stage_at) from waiting),
    'oldest_waiting_minutes', (select floor(extract(epoch from now() - min(stage_at)) / 60)::int from waiting),
    'replied_30d', (select count(*) from replies),
    'first_reply_seconds', (select round(avg(seconds))::bigint from replies),
    'rated', (select count(*) from rated),
    'happy', (select count(*) from rated where rating = 'up'))
    into v;
  return v;
end;
$$;

-- 7. The console's list and conversation: the Test mark, the answer, and why there is no WhatsApp button.
drop function public.admin_support_threads();
create function public.admin_support_threads()
returns table (id uuid, status text, created_at timestamptz, last_message_at timestamptz, last_from text, unread int,
               who text, email text, salon text, salon_code text, role text, context jsonb, preview text, handover boolean,
               stage text, stage_at timestamptz, first_asked_at timestamptz, first_reply_at timestamptz,
               test boolean, rating text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return query
    select t.id, t.status, t.created_at, t.last_message_at, t.last_from,
           (select count(*)::int from support_messages m where m.thread_id = t.id and m.author = 'user'
              and m.created_at > coalesce(t.support_read_at, '-infinity')),
           coalesce(t.name, mm.display_name, u.raw_user_meta_data ->> 'display_name'),
           coalesce(t.email, case when u.email not like '%.staff.internal' then u.email::text end),
           b.name, b.code, mm.role::text, t.context,
           -- What they last wrote (the assistant's answer is in the conversation).
           (select left(m.body, 140) from support_messages m where m.thread_id = t.id and m.author = 'user'
            order by m.created_at desc limit 1),
           t.handover, t.stage, t.stage_at,
           (select min(m.created_at) from support_messages m where m.thread_id = t.id and m.author = 'user'),
           (select min(m.created_at) from support_messages m where m.thread_id = t.id and m.author = 'support'),
           public.support_is_test(t.test, t.business_id),
           public.support_last_rating(t.id)
    from support_threads t
    left join auth.users u on u.id = t.user_id
    left join businesses b on b.id = t.business_id
    left join lateral (select * from members m2 where m2.user_id = t.user_id and m2.business_id = t.business_id
                       order by m2.created_at limit 1) mm on true
    order by array_position(array['waiting_team', 'new', 'waiting_salon', 'solved', 'closed'], t.stage), t.last_message_at desc
    limit 500;
end;
$$;
revoke execute on function public.admin_support_threads() from public, anon;
grant execute on function public.admin_support_threads() to authenticated;

create or replace function public.admin_support_thread(p_thread uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  t support_threads;
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  update support_threads set support_read_at = clock_timestamp() where id = p_thread returning * into t;
  if t.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  return public.support_thread_json(t.id) || jsonb_build_object(
    'stage', t.stage,
    'whatsapp', public.support_whatsapp_of(t.id),
    -- A number they gave, without saying WhatsApp is OK: the console says why it cannot use it.
    'phone_no_ok', exists (select 1 from owner_contacts c where c.user_id = t.user_id and c.phone is not null
                           and not c.whatsapp_ok),
    -- The language to greet them in on WhatsApp.
    'language', case when t.user_id is not null then public.account_language(t.user_id)
                     else coalesce(nullif(t.context ->> 'language', ''), 'en') end,
    'test', t.test,
    'test_salon', public.support_is_test(false, t.business_id),
    'test_note', t.test_note,
    'last_rating', public.support_last_rating(t.id),
    'rated_at', (select max(r.created_at) from support_ratings r where r.thread_id = t.id),
    'notes', coalesce((select jsonb_agg(jsonb_build_object('id', n.id, 'author', n.author, 'body', n.body,
                                                           'created_at', n.created_at) order by n.created_at)
                       from support_notes n where n.thread_id = t.id), '[]'::jsonb));
end;
$$;

-- 8. Reply on WhatsApp: the answer (when one is typed) is kept as before; the note says who replied there.
create or replace function public.admin_support_whatsapp(p_thread uuid, p_body text) returns text
language plpgsql security definer set search_path = public as $$
declare
  t support_threads;
  v_phone text;
  v_body text := btrim(coalesce(p_body, ''));
  v_name text := public.platform_admin_name();
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select * into t from support_threads where id = p_thread for update;
  if t.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  v_phone := public.support_whatsapp_of(t.id);
  if v_phone is null then
    raise exception 'no_whatsapp_ok' using errcode = '22023';
  end if;
  if v_body <> '' then
    perform public.support_add(t.id, 'support', v_body, 'whatsapp');
  end if;
  update support_threads set handover = true where id = t.id;
  insert into support_notes (thread_id, author_id, author, body)
  values (t.id, auth.uid(), v_name, 'Replied on WhatsApp by ' || v_name);
  perform public.platform_audit_write('support:whatsapp', t.business_id, public.support_who(t.id), null,
    jsonb_build_object('channel', 'whatsapp', 'answer', v_body <> ''));
  return v_phone;
end;
$$;
