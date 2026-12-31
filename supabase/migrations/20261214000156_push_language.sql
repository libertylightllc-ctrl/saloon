-- Pushes in the person's language (Batch 2, item 7, approved by the owner on 14 Dec 2026). The push sender (send-push)
-- now words each push itself, with the app's own words for the alert, so it needs what the app's alerts list uses:
-- the alert's details (data), the person's language and the salon's currency and time zone. claim_pending_push gives
-- them back as well; it still takes a batch in one step exactly as before (20261020000056_push_claim.sql).
-- The language: the one the person last used the app in at that salon (member_seen, written whenever it changes),
-- else the one they signed up in (their account's user_metadata), else English.
-- The extra columns come at the end, so the push sender that is live now keeps working until the new one is published.

drop function public.claim_pending_push(int);

create function public.claim_pending_push(p_limit int default 300)
returns table (id uuid, member_id uuid, type text, title text, body text, entity_type text, entity_id uuid, tokens text[],
               data jsonb, language text, currency text, timezone text)
language sql volatile security definer set search_path = public as $$
  with taken as (
    update notifications n set pushed_at = now()
    where n.id in (select x.id from notifications x
                   where x.pushed_at is null and x.created_at > now() - interval '1 day'
                   order by x.created_at limit greatest(p_limit, 1) for update skip locked)
    returning n.id, n.member_id, n.type, n.title, n.body, n.entity_type, n.entity_id, n.created_at, n.data
  )
  select t.id, t.member_id, t.type, t.title, t.body, t.entity_type, t.entity_id,
         coalesce((select array_agg(p.token order by p.token) from push_tokens p where p.member_id = t.member_id), '{}'),
         coalesce(t.data, '{}'::jsonb),
         coalesce(
           (select ms.language from member_seen ms where ms.member_id = t.member_id
              and ms.language in ('en', 'ar', 'hi', 'ur', 'es', 'fr', 'pt')),
           (select u.raw_user_meta_data ->> 'language' from members mm join auth.users u on u.id = mm.user_id
            where mm.id = t.member_id and u.raw_user_meta_data ->> 'language' in ('en', 'ar', 'hi', 'ur', 'es', 'fr', 'pt')),
           'en'),
         b.currency, b.timezone
  from taken t
  left join members m on m.id = t.member_id
  left join businesses b on b.id = m.business_id
  order by t.created_at
$$;
revoke execute on function public.claim_pending_push(int) from public, anon, authenticated;
grant execute on function public.claim_pending_push(int) to service_role;
