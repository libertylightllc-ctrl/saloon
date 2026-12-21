-- Help A to Z, Part 4: the new assistant (owner's brief, 20 Dec 2026; plan approved 20 Dec; SQL shown 21 Dec).
-- Free forever: the AI services are Groq and Cloudflare only. No existing row is changed or deleted, except
-- questions-without-an-article older than 90 days (choice 5).

-- 1. AI calls: Groq and Cloudflare only (owner, 20 Dec). Refused if any 'anthropic' row exists (there should be none).
alter table public.support_ai_calls drop constraint support_ai_calls_provider_check;
alter table public.support_ai_calls
  add constraint support_ai_calls_provider_check check (provider in ('groq', 'cloudflare'));

-- 2. "Did this help? Yes / No", per salon, person, article and answer (a second tap changes the first). A person's
--    answers go when their account is deleted.
create table public.help_feedback (
  id bigint generated always as identity primary key,
  business_id uuid not null references public.businesses (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  article_id text not null check (article_id ~ '^[a-z0-9-]{2,60}$'),
  message_id uuid references public.support_messages (id) on delete set null,
  helped boolean not null,
  language text not null check (language in ('en', 'ar', 'hi', 'ur', 'es', 'fr', 'pt')),
  role text,
  country_code text,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp()
);
create unique index help_feedback_once on public.help_feedback (business_id, user_id, article_id, message_id)
  nulls not distinct;
create index help_feedback_day on public.help_feedback (created_at);

-- 3. Questions no article matched, masked (phones, emails, card and customer numbers), kept 90 days (choice 5).
create table public.help_misses (
  id bigint generated always as identity primary key,
  business_id uuid references public.businesses (id) on delete cascade,
  question text not null check (char_length(question) between 1 and 300),
  language text not null check (language in ('en', 'ar', 'hi', 'ur', 'es', 'fr', 'pt')),
  role text,
  source text not null check (source in ('search', 'chat')),
  created_at timestamptz not null default clock_timestamp()
);
create index help_misses_day on public.help_misses (created_at);

-- 4. "Ask For This Feature": one ask per salon and feature, counted by feature and country in the Console.
create table public.help_feature_requests (
  business_id uuid not null references public.businesses (id) on delete cascade,
  feature text not null check (feature ~ '^[a-z0-9_]{2,40}$'),
  country_code text,
  asked_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default clock_timestamp(),
  primary key (business_id, feature)
);

alter table public.help_feedback enable row level security;
alter table public.help_misses enable row level security;
alter table public.help_feature_requests enable row level security;
revoke all on public.help_feedback, public.help_misses, public.help_feature_requests from anon, authenticated;
-- No policies: the app writes through the functions below; only platform owners read (Console, Part 5).

-- 5. Saved answers know their language, their article and the questions they answer (Layer 1 uses them first).
alter table public.support_saved_replies
  add column language text not null default 'en' check (language in ('en', 'ar', 'hi', 'ur', 'es', 'fr', 'pt')),
  add column article_id text check (article_id ~ '^[a-z0-9-]{2,60}$'),
  add column phrases text[] not null default '{}' check (cardinality(phrases) <= 30),
  add column uses int not null default 0 check (uses >= 0);

-- Phones, emails, card numbers and customer numbers out of a question before it is saved.
create function public.help_mask(p text) returns text
language sql immutable set search_path = public as $$
  select left(btrim(
    regexp_replace(
      regexp_replace(
        regexp_replace(coalesce(p, ''), '[^\s@]+@[^\s@]+\.[^\s@]+', '[email]', 'g'),
        '\mC-?\d{3,}\M', '[customer]', 'gi'),
      '\+?\d[\d\s().-]{6,}\d', '[number]', 'g')), 300)
$$;

-- The signed-in person's role in a salon, or null when they are not an active member.
create function public.help_member_role(p_business uuid) returns text
language sql stable security definer set search_path = public as $$
  select role::text from members where business_id = p_business and user_id = auth.uid() and active limit 1
$$;
revoke execute on function public.help_member_role(uuid) from public, anon, authenticated;

-- 6. Did this help?
create function public.help_rate(p_business uuid, p_article text, p_helped boolean, p_language text,
                                 p_message uuid default null) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_role text := public.help_member_role(p_business);
begin
  if v_role is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_helped is null or p_article !~ '^[a-z0-9-]{2,60}$'
     or p_language not in ('en', 'ar', 'hi', 'ur', 'es', 'fr', 'pt') then
    raise exception 'invalid_help_rating' using errcode = '22023';
  end if;
  if p_message is not null and not exists (
       select 1 from support_messages m join support_threads t on t.id = m.thread_id
       where m.id = p_message and t.business_id = p_business) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  insert into help_feedback (business_id, user_id, article_id, message_id, helped, language, role, country_code)
  values (p_business, auth.uid(), p_article, p_message, p_helped, p_language, v_role,
          (select country_code from businesses where id = p_business))
  on conflict (business_id, user_id, article_id, message_id) do update
    set helped = excluded.helped, language = excluded.language, updated_at = clock_timestamp();
end;
$$;
revoke execute on function public.help_rate(uuid, text, boolean, text, uuid) from public, anon;
grant execute on function public.help_rate(uuid, text, boolean, text, uuid) to authenticated;

-- 7. A question no article matched (at most 200 a salon a day; who asked is not saved).
create function public.help_miss(p_business uuid, p_question text, p_language text, p_source text) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_role text := public.help_member_role(p_business);
  v_question text := public.help_mask(p_question);
begin
  if v_role is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if v_question = '' or p_language not in ('en', 'ar', 'hi', 'ur', 'es', 'fr', 'pt')
     or p_source not in ('search', 'chat') then
    raise exception 'invalid_help_miss' using errcode = '22023';
  end if;
  if (select count(*) from help_misses m
      where m.business_id = p_business and m.created_at > now() - interval '1 day') >= 200 then
    return;
  end if;
  insert into help_misses (business_id, question, language, role, source)
  values (p_business, v_question, p_language, v_role, p_source);
end;
$$;
revoke execute on function public.help_miss(uuid, text, text, text) from public, anon;
grant execute on function public.help_miss(uuid, text, text, text) to authenticated;

-- 8. Ask For This Feature (owner and manager). True when this salon had not asked for it before.
create function public.help_ask_feature(p_business uuid, p_feature text) returns boolean
language plpgsql security definer set search_path = public as $$
declare
  v_new boolean;
begin
  if not public.has_role(p_business, array['owner', 'manager']::public.member_role[]) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_feature !~ '^[a-z0-9_]{2,40}$' then
    raise exception 'invalid_feature' using errcode = '22023';
  end if;
  insert into help_feature_requests (business_id, feature, country_code, asked_by)
  values (p_business, p_feature, (select country_code from businesses where id = p_business), auth.uid())
  on conflict (business_id, feature) do nothing;
  v_new := found;
  return v_new;
end;
$$;
revoke execute on function public.help_ask_feature(uuid, text) from public, anon;
grant execute on function public.help_ask_feature(uuid, text) to authenticated;

-- 9. Saved answers in the Console with their language, article and questions (old 3-argument calls still work).
drop function public.admin_save_reply(text, text, uuid);
create function public.admin_save_reply(p_title text, p_body text, p_id uuid default null,
                                        p_language text default 'en', p_article text default null,
                                        p_phrases text[] default '{}') returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_title text := btrim(coalesce(p_title, ''));
  v_body text := btrim(coalesce(p_body, ''));
  v_lang text := coalesce(p_language, 'en');
  v_article text := nullif(btrim(coalesce(p_article, '')), '');
  v_phrases text[] := coalesce((select array_agg(distinct lower(btrim(x))) from unnest(p_phrases) x
                                where btrim(x) <> ''), '{}');
  r support_saved_replies;
  v_id uuid;
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if length(v_title) < 2 or length(v_title) > 60 or length(v_body) < 2 or length(v_body) > 2000
     or v_lang not in ('en', 'ar', 'hi', 'ur', 'es', 'fr', 'pt') or v_article !~ '^[a-z0-9-]{2,60}$'
     or cardinality(v_phrases) > 30 or exists (select 1 from unnest(v_phrases) x where length(x) > 120) then
    raise exception 'invalid_saved_reply' using errcode = '22023';
  end if;
  if p_id is null then
    insert into support_saved_replies (title, body, created_by, language, article_id, phrases)
    values (v_title, v_body, auth.uid(), v_lang, v_article, v_phrases) returning id into v_id;
    perform public.platform_audit_write('support:saved_reply', null, v_title, null,
      jsonb_build_object('title', v_title, 'body', left(v_body, 500), 'language', v_lang, 'article', v_article,
                         'phrases', v_phrases));
    return v_id;
  end if;
  select * into r from support_saved_replies where id = p_id and removed_at is null for update;
  if r.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if r.title = v_title and r.body = v_body and r.language = v_lang and r.article_id is not distinct from v_article
     and r.phrases = v_phrases then
    return r.id;
  end if;
  update support_saved_replies
     set title = v_title, body = v_body, language = v_lang, article_id = v_article, phrases = v_phrases,
         updated_at = now()
   where id = r.id;
  perform public.platform_audit_write('support:saved_reply', null, v_title,
    jsonb_build_object('title', r.title, 'body', left(r.body, 500), 'language', r.language, 'article', r.article_id,
                       'phrases', r.phrases),
    jsonb_build_object('title', v_title, 'body', left(v_body, 500), 'language', v_lang, 'article', v_article,
                       'phrases', v_phrases));
  return r.id;
end;
$$;
revoke execute on function public.admin_save_reply(text, text, uuid, text, text, text[]) from public, anon;
grant execute on function public.admin_save_reply(text, text, uuid, text, text, text[]) to authenticated;

create or replace function public.admin_saved_replies() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'title', r.title, 'body', r.body,
                                                       'updated_at', r.updated_at, 'language', r.language,
                                                       'article_id', r.article_id, 'phrases', r.phrases,
                                                       'uses', r.uses) order by lower(r.title))
                   from support_saved_replies r where r.removed_at is null), '[]'::jsonb);
end;
$$;

-- 10. The Console's 30-day first-reply average counts only questions asked in the last 30 days (it showed 844 h
--     because answers on 28 Nov to questions of 12 Oct were counted). Only the "replies" line changes.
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
    select extract(epoch from answered - asked) as seconds from answers
    where asked is not null and asked > now() - interval '30 days'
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

-- 11. Questions without an article are kept 90 days.
select cron.schedule('help-misses-90-days', '40 3 * * *',
  $$delete from public.help_misses where created_at < now() - interval '90 days'$$);
