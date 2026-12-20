-- Dry run of step 1 (20261221000176_help_part1.sql): everything in one
-- transaction, checked, then rolled back by a forced error. Nothing stays.
begin isolation level repeatable read;
create temp table _fp as select
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.sale_lines t) as fp_sale_lines,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.sale_payments t) as fp_sale_payments,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.refunds t) as fp_refunds,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.journal_entries t) as fp_journal_entries,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.journal_lines t) as fp_journal_lines,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.stock_movements t) as fp_stock_movements,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.loyalty_entries t) as fp_loyalty_entries,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.audit_log t) as fp_audit_log,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['handover_at', 'team_replied_at']::text[])::text, ',' order by t.id::text)), '') from public.support_threads t) as fp_support_threads,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['article_id', 'layer']::text[])::text, ',' order by t.id::text)), '') from public.support_messages t) as fp_support_messages,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.support_saved_replies t) as fp_support_saved_replies,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.platform_settings t) as fp_platform_settings,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.customers t) as fp_customers,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.businesses t) as fp_businesses;
create temp table _acl as select p.proname, p.proacl::text from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('admin_support_stats', 'admin_support_threads', 'claim_support_assistant', 'dispatch_support_assistant', 'support_add', 'support_assistant_reply', 'support_stage_sync');
-- Help A to Z, part 1 (owner's brief and OK, 20 Dec 2026): who answers a chat, Reply And Close, each AI call saved,
-- and the Console's support numbers.
--  1. Whose turn: the help (articles, saved answers, then free AI) answers a new message unless a person on the team
--     answered within the last hour. A chat the AI handed over that nobody has answered yet goes back to the help 1 hour
--     after the handover. Such a chat stays the team's (handover stays on, so it stays in their inbox); its message
--     waits up to 5 minutes for the help, as a new chat does, before the team is emailed.
--  2. Reply And Close: the team's answer and Closed in one step.
--  3. Every AI call is saved: which service, the model, its status and its token counts. Never the text.
--  4. The Console: "First reply" times the latest question, from the first message after the team's previous answer;
--     the 30-day average counts each answer that way; the Waiting card also counts test salons' chats, separately.
-- Adds columns, one table and functions. The only rows changed: the two new columns of existing support chats, filled
-- from their own messages. Nothing is deleted.

-- 1. When the team last answered, and when the chat was handed over.
alter table public.support_threads
  add column team_replied_at timestamptz,
  add column handover_at timestamptz;
update public.support_threads t set team_replied_at = m.at
from (select thread_id, max(created_at) as at from public.support_messages where author = 'support' group by thread_id) m
where m.thread_id = t.id;
-- Handed over before today: the time of the AI's or the team's last answer (the moment it was handed over is not kept).
update public.support_threads t set handover_at = coalesce(
  (select max(m.created_at) from public.support_messages m where m.thread_id = t.id and m.author in ('assistant', 'support')),
  t.last_message_at)
where t.handover;

-- From now on the handover time is kept whenever a chat is handed to a person: by the AI, a team answer or a status
-- the team sets (so the help stays out for the next hour); it is cleared when the chat goes back to the help.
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
  if new.handover and not old.handover then
    new.handover_at := clock_timestamp();
  elsif not new.handover then
    new.handover_at := null;
  end if;
  return new;
end;
$$;

-- 2. What wrote each answer, and the article it shows (used from part 4 on).
alter table public.support_messages
  add column layer text check (layer in ('saved', 'article', 'setup', 'not_yet', 'ai', 'tip', 'handover')),
  add column article_id text check (article_id ~ '^[a-z0-9-]{2,60}$');

-- 3. Every AI call: service, model, status, tokens. Never the question or the answer.
create table public.support_ai_calls (
  id bigint generated always as identity primary key,
  thread_id uuid references public.support_threads (id) on delete set null,
  provider text not null check (provider in ('groq', 'cloudflare', 'anthropic')),
  model text not null check (char_length(model) <= 80),
  purpose text not null default 'answer' check (purpose in ('answer', 'tip')),
  status int not null check (status between 0 and 599),   -- the service's HTTP status; 0 when it never answered
  error text check (char_length(error) <= 300),
  prompt_tokens int check (prompt_tokens >= 0),
  completion_tokens int check (completion_tokens >= 0),
  total_tokens int check (total_tokens >= 0),
  ms int check (ms >= 0),
  created_at timestamptz not null default clock_timestamp()
);
create index support_ai_calls_day on public.support_ai_calls (created_at);
alter table public.support_ai_calls enable row level security;
revoke all on public.support_ai_calls from anon, authenticated;

create function public.support_ai_call(p_thread uuid, p_provider text, p_model text, p_purpose text, p_status int,
                                       p_error text, p_prompt int, p_completion int, p_total int, p_ms int) returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into support_ai_calls (thread_id, provider, model, purpose, status, error, prompt_tokens, completion_tokens,
                                total_tokens, ms)
  values (p_thread, p_provider, left(p_model, 80), coalesce(p_purpose, 'answer'), coalesce(p_status, 0),
          left(p_error, 300), p_prompt, p_completion, p_total, p_ms);
end;
$$;
revoke execute on function public.support_ai_call(uuid, text, text, text, int, text, int, int, int, int)
  from public, anon, authenticated;
grant execute on function public.support_ai_call(uuid, text, text, text, int, text, int, int, int, int) to service_role;

-- The Console: today's AI calls per service against its free daily limit.
create function public.admin_ai_use(p_days int default 1) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object('provider', provider, 'calls', calls, 'ok', ok,
                                                       'tokens', tokens, 'last_fail', last_fail) order by provider)
    from (select provider, count(*) as calls, count(*) filter (where status between 200 and 299) as ok,
                 coalesce(sum(total_tokens), 0) as tokens,
                 (select c2.status || ' ' || coalesce(c2.error, '') from support_ai_calls c2
                  where c2.provider = c.provider and c2.status not between 200 and 299
                    and c2.created_at > now() - make_interval(days => greatest(coalesce(p_days, 1), 1))
                  order by c2.created_at desc limit 1) as last_fail
          from support_ai_calls c
          where c.created_at > now() - make_interval(days => greatest(coalesce(p_days, 1), 1))
          group by provider) x), '[]'::jsonb);
end;
$$;
revoke execute on function public.admin_ai_use(int) from public, anon;
grant execute on function public.admin_ai_use(int) to authenticated;

-- 4. Whose turn it is.
create function public.support_help_turn(t public.support_threads) returns boolean
language sql stable set search_path = public as $$
  select t.status = 'open' and t.last_from = 'user' and t.last_message_at > now() - interval '1 day'
     and (not t.handover or coalesce(t.team_replied_at, t.handover_at, '-infinity') < now() - interval '1 hour')
$$;
revoke execute on function public.support_help_turn(public.support_threads) from public, anon, authenticated;

create or replace function public.claim_support_assistant()
returns table (thread_id uuid, signed_in boolean, who text, role text, salon text, country_code text, modes text,
               plan_active boolean, people int, context jsonb, messages jsonb)
language plpgsql security definer set search_path = public as $$
begin
  if not (select support_assistant from platform_settings limit 1) then
    return;
  end if;
  return query
  with claimed as (
    update support_threads t set assistant_claimed_at = clock_timestamp()
    where public.support_help_turn(t)
      and (t.assistant_claimed_at is null or t.assistant_claimed_at < now() - interval '2 minutes')
    returning t.*
  )
  select c.id, c.user_id is not null, coalesce(c.name, mm.display_name), mm.role::text, b.name, b.country_code,
         (select string_agg(distinct br.mode::text, ', ') from branches br where br.business_id = b.id),
         (select s.paid_until >= public.business_today(b.id) from subscriptions s where s.business_id = b.id),
         (select q.people from public.plan_quote(b.id) q),
         c.context,
         (select jsonb_agg(jsonb_build_object('author', m.author, 'body', m.body) order by m.created_at)
          from (select * from support_messages m2 where m2.thread_id = c.id order by m2.created_at desc limit 30) m)
  from claimed c
  left join businesses b on b.id = c.business_id
  left join lateral (select * from members m3 where m3.user_id = c.user_id and m3.business_id = c.business_id
                     order by m3.created_at limit 1) mm on true;
end;
$$;

create or replace function public.dispatch_support_assistant() returns bigint
language plpgsql security definer set search_path = public as $$
declare
  v_url text := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url');
  v_key text := (select decrypted_secret from vault.decrypted_secrets where name = 'anon_key');
begin
  if v_url is null or v_key is null or not (select support_assistant from platform_settings limit 1)
     or not exists (select 1 from support_threads t where public.support_help_turn(t)) then
    return null;
  end if;
  return net.http_post(url := v_url || '/functions/v1/support-assistant', body := '{}'::jsonb,
                       headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_key));
end;
$$;

create or replace function public.support_add(p_thread uuid, p_author text, p_body text, p_channel text default 'app') returns void
language plpgsql security definer set search_path = public as $$
declare
  v_body text := btrim(coalesce(p_body, ''));
  v_assistant boolean := coalesce((select support_assistant from platform_settings limit 1), true);
  -- A chat a person has, but nobody on the team has answered in the last hour: the help answers first. Like a new
  -- chat, it waits up to 5 minutes for the help before the team is emailed.
  v_help boolean := coalesce((select t.handover and t.stage <> 'closed'
                                     and coalesce(t.team_replied_at, t.handover_at, '-infinity') < now() - interval '1 hour'
                              from support_threads t where t.id = p_thread), false);
begin
  if length(v_body) < 1 or length(v_body) > 2000 then
    raise exception 'message_required' using errcode = '22023';
  end if;
  -- An answer opens a closed conversation again, unless the person has a newer one open (one open conversation each).
  if p_author = 'support' and exists (
       select 1 from support_threads t where t.id = p_thread and t.stage = 'closed' and t.user_id is not null
         and exists (select 1 from support_threads o where o.user_id = t.user_id and o.status = 'open' and o.id <> t.id)) then
    raise exception 'already_open' using errcode = '22023';
  end if;
  -- At most 10 messages a minute in one conversation.
  if p_author = 'user' and (select count(*) from support_messages where thread_id = p_thread and author = 'user'
                            and created_at > now() - interval '1 minute') >= 10 then
    raise exception 'rate_limited' using errcode = '22023';
  end if;
  -- The moment itself (not the transaction's start), so messages and "read" marks keep their exact order.
  insert into support_messages (thread_id, author, author_user_id, body, created_at, channel)
  values (p_thread, p_author, auth.uid(), v_body, clock_timestamp(), coalesce(p_channel, 'app'));
  -- (Every value on the right is the conversation as it was before this message.)
  update support_threads set last_message_at = clock_timestamp(), last_from = p_author,
    handover = case when p_author = 'user' and stage = 'closed' then false else handover end,
    stage = case
      when p_author = 'user' and stage = 'closed' then case when v_assistant then 'new' else 'waiting_team' end
      when p_author = 'user' and v_help and v_assistant then 'new'
      when p_author = 'user' and (handover or stage in ('solved', 'waiting_team') or not v_assistant) then 'waiting_team'
      when p_author = 'user' then 'new'
      when p_author = 'support' then 'waiting_salon'
      else stage end,
    alerted_at = case when p_author = 'user' then null else alerted_at end,
    -- When a person on the team last answered: for 1 hour after it, new messages stay with the team (owner, 20 Dec).
    team_replied_at = case when p_author = 'support' then clock_timestamp() else team_replied_at end,
    user_read_at = case when p_author = 'user' then clock_timestamp() else user_read_at end,
    -- Only a platform owner's own answer marks the conversation read in the console (the assistant's does not).
    support_read_at = case when p_author = 'support' then clock_timestamp() else support_read_at end
  where id = p_thread;
end;
$$;

-- The help's answer: two more arguments (what wrote it, its article); the old three-argument call keeps working.
drop function public.support_assistant_reply(uuid, text, boolean);
create function public.support_assistant_reply(p_thread uuid, p_body text, p_handover boolean,
                                               p_layer text default null, p_article text default null) returns boolean
language plpgsql security definer set search_path = public as $$
declare
  t support_threads;
  m members;
begin
  select * into t from support_threads where id = p_thread for update;
  if t.id is null or not public.support_help_turn(t) then
    return false;
  end if;
  perform public.support_add(t.id, 'assistant', p_body);
  -- What wrote it (the help's article, a saved answer, the AI …) and the article it shows.
  update support_messages set layer = p_layer, article_id = p_article
  where id = (select id from support_messages where thread_id = t.id and author = 'assistant' order by created_at desc limit 1);
  -- A chat the team has stays the team's (in its inbox) when the help answers it after the hour.
  update support_threads set handover = t.handover or coalesce(p_handover, false), assistant_claimed_at = null,
    handover_at = case when coalesce(p_handover, false) then clock_timestamp() else handover_at end,
    stage = case when coalesce(p_handover, false) then 'waiting_team' else 'waiting_salon' end,
    -- A conversation handed to a person is emailed to platform owners.
    alerted_at = case when coalesce(p_handover, false) then null else alerted_at end
  where id = t.id;
  select * into m from members where user_id = t.user_id and active
    order by (business_id is not distinct from t.business_id) desc, created_at limit 1;
  if m.id is not null then
    insert into notifications (business_id, member_id, type, title, body, data, entity_type, entity_id)
    values (m.business_id, m.id, 'support_reply', 'Saloqo support answered',
            left(btrim(p_body), 140), jsonb_build_object('preview', left(btrim(p_body), 140)), 'support', t.id);
  end if;
  return true;
end;
$$;
revoke execute on function public.support_assistant_reply(uuid, text, boolean, text, text) from public, anon, authenticated;
grant execute on function public.support_assistant_reply(uuid, text, boolean, text, text) to service_role;

-- 5. Reply And Close: the team's answer, then Closed (the answer means no reason is needed).
create function public.admin_support_reply_close(p_thread uuid, p_body text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  perform public.admin_support_reply(p_thread, p_body);
  perform public.admin_support_set_stage(p_thread, 'closed', null);
end;
$$;
revoke execute on function public.admin_support_reply_close(uuid, text) from public, anon;
grant execute on function public.admin_support_reply_close(uuid, text) to authenticated;

-- 6. The Console's numbers.
drop function public.admin_support_threads();
create function public.admin_support_threads()
returns table (id uuid, status text, created_at timestamptz, last_message_at timestamptz, last_from text, unread int,
               who text, email text, salon text, salon_code text, role text, context jsonb, preview text, handover boolean,
               stage text, stage_at timestamptz, first_asked_at timestamptz, first_reply_at timestamptz,
               test boolean, rating text, round_asked_at timestamptz, round_reply_at timestamptz)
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
           public.support_last_rating(t.id),
           -- The latest question a person answered: from the first message after the team's previous answer to the
           -- team's latest answer (owner, 20 Dec: "First reply: 46 days" counted from the very first message).
           (select min(m.created_at) from support_messages m where m.thread_id = t.id and m.author = 'user'
              and m.created_at < r.last_reply
              and m.created_at > coalesce((select max(p.created_at) from support_messages p where p.thread_id = t.id
                                            and p.author = 'support' and p.created_at < r.last_reply), '-infinity')),
           r.last_reply
    from support_threads t
    left join lateral (select max(m.created_at) as last_reply from support_messages m
                       where m.thread_id = t.id and m.author = 'support') r on true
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
  ), answers as (
    -- Each answer by a person in the last 30 days, timed from the first message after the team's previous answer.
    select a.created_at as answered,
           (select min(u.created_at) from support_messages u where u.thread_id = a.thread_id and u.author = 'user'
              and u.created_at < a.created_at
              and u.created_at > coalesce((select max(p.created_at) from support_messages p where p.thread_id = a.thread_id
                                            and p.author = 'support' and p.created_at < a.created_at), '-infinity')) as asked
    from support_messages a join threads t on t.id = a.thread_id
    where a.author = 'support' and a.created_at > now() - interval '30 days'
  ), replies as (
    select extract(epoch from answered - asked) as seconds from answers where asked is not null
  ), rated as (
    select public.support_last_rating(t.id) as rating from threads t
    where exists (select 1 from support_ratings r where r.thread_id = t.id)
  )
  select jsonb_build_object(
    'open', (select count(*) from threads where stage in ('new', 'waiting_team', 'waiting_salon')),
    'waiting', (select count(*) from waiting),
    -- Test salons are left out above; their waiting chats are counted here so the card can say so.
    'waiting_test', (select count(*) from support_threads t where t.stage = 'waiting_team'
                       and public.support_is_test(t.test, t.business_id)),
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


do $dry$
declare d text; j jsonb;
begin
  if (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'admin_ai_use') <> 1 or (select md5(p.prosrc) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'admin_ai_use') <> '14a9a2b34c48b5a2574d7f7cf543a68f' then raise exception 'function % not as in the repo', 'admin_ai_use'; end if;
  if (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'admin_support_reply_close') <> 1 or (select md5(p.prosrc) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'admin_support_reply_close') <> '6fbbe00713528706f6a422f8e51fe9ca' then raise exception 'function % not as in the repo', 'admin_support_reply_close'; end if;
  if (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'admin_support_stats') <> 1 or (select md5(p.prosrc) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'admin_support_stats') <> '853a0b7199ffc5908acb9d7507521e0d' then raise exception 'function % not as in the repo', 'admin_support_stats'; end if;
  if (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'admin_support_threads') <> 1 or (select md5(p.prosrc) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'admin_support_threads') <> '85120e0231ab3c4d36916d1cb281f522' then raise exception 'function % not as in the repo', 'admin_support_threads'; end if;
  if (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'claim_support_assistant') <> 1 or (select md5(p.prosrc) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'claim_support_assistant') <> '3a3247739023d68e4e779e035070bc22' then raise exception 'function % not as in the repo', 'claim_support_assistant'; end if;
  if (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'dispatch_support_assistant') <> 1 or (select md5(p.prosrc) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'dispatch_support_assistant') <> '979b9dc78f5a59d27da5b19b7c44e810' then raise exception 'function % not as in the repo', 'dispatch_support_assistant'; end if;
  if (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'support_add') <> 1 or (select md5(p.prosrc) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'support_add') <> 'ef0a87457be653862f9133773359ca02' then raise exception 'function % not as in the repo', 'support_add'; end if;
  if (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'support_ai_call') <> 1 or (select md5(p.prosrc) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'support_ai_call') <> '07ef4834c237125c183e420b46c53eab' then raise exception 'function % not as in the repo', 'support_ai_call'; end if;
  if (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'support_assistant_reply') <> 1 or (select md5(p.prosrc) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'support_assistant_reply') <> '1fb376c1dd304598f947bb473425f106' then raise exception 'function % not as in the repo', 'support_assistant_reply'; end if;
  if (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'support_help_turn') <> 1 or (select md5(p.prosrc) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'support_help_turn') <> '5f1f44374e55ec6aa279977869a725ee' then raise exception 'function % not as in the repo', 'support_help_turn'; end if;
  if (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'support_stage_sync') <> 1 or (select md5(p.prosrc) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'support_stage_sync') <> 'f5eaad665b7f17c151b1a20dcf8ca664' then raise exception 'function % not as in the repo', 'support_stage_sync'; end if;
  if exists (select 1 from _acl a join pg_proc p on p.proname = a.proname and p.pronamespace = 'public'::regnamespace
             where p.proacl::text is distinct from a.proacl) then
    raise exception 'who may call a replaced function changed';
  end if;
  if exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('admin_ai_use', 'admin_support_reply_close', 'support_ai_call', 'support_help_turn')
             and ((p.prosecdef and has_function_privilege('anon', p.oid, 'execute') and p.proname in ('admin_ai_use', 'admin_support_reply_close', 'support_ai_call', 'support_help_turn'))
                  or not coalesce(p.proconfig, '{}') @> array['search_path=public'])) then
    raise exception 'a new function with the database''s rights callable without signing in, or without a fixed search path';
  end if;
  select to_jsonb(a) into j from (select
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.sale_lines t) as fp_sale_lines,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.sale_payments t) as fp_sale_payments,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.refunds t) as fp_refunds,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.journal_entries t) as fp_journal_entries,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.journal_lines t) as fp_journal_lines,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.stock_movements t) as fp_stock_movements,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.loyalty_entries t) as fp_loyalty_entries,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.audit_log t) as fp_audit_log,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['handover_at', 'team_replied_at']::text[])::text, ',' order by t.id::text)), '') from public.support_threads t) as fp_support_threads,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['article_id', 'layer']::text[])::text, ',' order by t.id::text)), '') from public.support_messages t) as fp_support_messages,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.support_saved_replies t) as fp_support_saved_replies,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.platform_settings t) as fp_platform_settings,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.customers t) as fp_customers,
  (select count(*)::text || ':' || coalesce(md5(string_agg((to_jsonb(t) - array['']::text[])::text, ',' order by t.id::text)), '') from public.businesses t) as fp_businesses) a;
  select string_agg(k, ', ') into d from _fp b, jsonb_each_text(to_jsonb(b)) e(k, v) where v is distinct from j ->> k;
  if d is not null then
    raise exception 'existing rows changed: %', d;
  end if;
  if exists (select 1 from public.support_threads t where t.team_replied_at is distinct from (select max(m.created_at) from public.support_messages m where m.thread_id = t.id and m.author = 'support')) then raise exception 'a chat whose team answer time is not its last team message'; end if;
  if exists (select 1 from public.support_threads where handover <> (handover_at is not null)) then raise exception 'a handover time missing, or on a chat not handed over'; end if;
  if exists (select 1 from public.support_messages where layer is not null or article_id is not null) then raise exception 'an old message got a layer or an article'; end if;
  if (select count(*) from public.support_ai_calls) <> 0 then raise exception 'AI calls made by the release'; end if;
  if exists (select 1 from pg_class where relnamespace = 'public'::regnamespace and relname = 'support_ai_calls' and not relrowsecurity) then raise exception 'support_ai_calls without row level security'; end if;
  if has_table_privilege('authenticated', 'public.support_ai_calls', 'select') or has_table_privilege('anon', 'public.support_ai_calls', 'select') then raise exception 'support_ai_calls readable from the app'; end if;
  raise exception 'DRY RUN OK, ROLLING BACK: step 1, 11 functions as in the repo (7 replaced, keeping who may call them; 4 new, none with the database''s rights callable without signing in), no existing row changed in sale_lines, sale_payments, refunds, journal_entries, journal_lines, stock_movements, loyalty_entries, audit_log, support_threads, support_messages, support_saved_replies, platform_settings, customers, businesses';
end
$dry$;
rollback;
