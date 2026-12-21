-- Help A to Z, part 4 (2): the chat shows what wrote each answer and its article, so the app can offer "Did this
-- help?", "Open The Article" and "Ask For This Feature" under it; a saved answer counts how often the help used it.
-- Nothing is deleted or rewritten: one function gains two fields, one small function is new.

-- 1. The conversation as the person asking sees it: each message also gives its layer and article (null for theirs
--    and the team's).
create or replace function public.support_thread_json(p_thread uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', t.id, 'status', t.status, 'name', t.name, 'email', t.email, 'stage', t.stage,
    'rating', public.support_rating_since_solved(t.id),
    'ask_rating', t.user_id is not null and t.stage = 'solved' and public.support_rating_since_solved(t.id) is null,
    'messages', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'author', m.author, 'body', m.body,
                                                             'created_at', m.created_at, 'channel', m.channel,
                                                             'layer', m.layer, 'article_id', m.article_id)
                                           order by m.created_at)
                          from support_messages m where m.thread_id = t.id), '[]'::jsonb))
  from support_threads t where t.id = p_thread
$$;

-- 2. The help used a saved answer (only the help function calls it).
create function public.help_saved_used(p_reply uuid) returns void
language sql security definer set search_path = public as $$
  update support_saved_replies set uses = uses + 1 where id = p_reply and removed_at is null
$$;
revoke execute on function public.help_saved_used(uuid) from public, anon, authenticated;
grant execute on function public.help_saved_used(uuid) to service_role;
