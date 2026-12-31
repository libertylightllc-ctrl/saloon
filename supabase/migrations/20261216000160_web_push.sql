-- Website notifications (the owner's Web Push brief, 16 Dec 2026). Until now only the phone apps could get pushes
-- (push_tokens, Expo); no phone app is installed against live, so nobody got alerts on a phone. A browser that the
-- person allows (More → Notifications, or the Home card) now gets the same alerts through its own free push service.
-- The private VAPID key that signs them lives only in a Supabase secret for send-push; this table holds what each
-- browser gave: where to send (endpoint) and its two public keys for the encryption.
-- Nothing already stored changes; the new table starts empty.

create table public.web_push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  endpoint text not null unique check (length(endpoint) between 20 and 1000),
  p256dh text not null check (p256dh ~ '^[A-Za-z0-9_-]{86,88}={0,2}$'),
  auth text not null check (auth ~ '^[A-Za-z0-9_-]{20,24}={0,2}$'),
  member_id uuid not null references public.members (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete cascade,
  branch_id uuid references public.branches (id) on delete set null,
  language text not null default 'en' check (language in ('en', 'ar', 'hi', 'ur', 'es', 'fr', 'pt')),
  device_label text check (length(device_label) <= 80),
  created_at timestamptz not null default now(),
  last_used_at timestamptz not null default now()
);
create index web_push_subscriptions_member_idx on public.web_push_subscriptions (member_id);
create index web_push_subscriptions_user_idx on public.web_push_subscriptions (user_id);

-- Each person sees only their own browsers; every change goes through the functions below (and send-push).
alter table public.web_push_subscriptions enable row level security;
create policy "people read their own website subscriptions" on public.web_push_subscriptions for select to authenticated
  using (user_id = auth.uid());
revoke insert, update, delete, truncate, references, trigger on public.web_push_subscriptions from anon, authenticated;
revoke select on public.web_push_subscriptions from anon;

-- The test stand-in for a browser's push service (supabase/functions/push-sink, local and CI only). This table stays
-- empty on live; only the browser tests' set-up adds its one row (e2e/support/global-setup.ts), and it can hold
-- nothing but the stand-in's address inside the local Docker network. Nobody signed in can read or change it.
create table public.web_push_test_sink (
  prefix text primary key check (prefix = 'http://kong:8000/functions/v1/push-sink/')
);
alter table public.web_push_test_sink enable row level security;
revoke all on public.web_push_test_sink from anon, authenticated;

-- Where a browser's push service is: the big browsers' own services (Chrome, Edge, Firefox, Safari, Samsung and the
-- other Chrome-based ones use these). Nothing else, so send-push never posts elsewhere; the test stand-in only where
-- the tests switched it on (above).
create function public.web_push_endpoint_ok(p_endpoint text) returns boolean
language sql stable set search_path = public as $$
  select coalesce(p_endpoint ~ ('^https://(fcm\.googleapis\.com|android\.googleapis\.com|updates\.push\.services\.mozilla\.com'
                                 || '|push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.push\.apple\.com'
                                 || '|[a-z0-9-]+\.notify\.windows\.com)/')
                  or exists (select 1 from public.web_push_test_sink t where starts_with(p_endpoint, t.prefix)), false)
$$;

-- This browser gets the signed-in person's alerts at this salon (one browser belongs to one person at a time; signing
-- in as someone else moves it). Also run each time the app opens with notifications on, to keep it current.
create function public.register_web_push(p_business uuid, p_branch uuid, p_endpoint text, p_p256dh text, p_auth text,
                                         p_language text default 'en', p_label text default null) returns void
language plpgsql security definer set search_path = public as $$
declare
  m members;
begin
  select * into m from members where business_id = p_business and user_id = auth.uid() and active;
  if m.id is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if not public.web_push_endpoint_ok(p_endpoint) or length(p_endpoint) > 1000
     or coalesce(p_p256dh, '') !~ '^[A-Za-z0-9_-]{86,88}={0,2}$' or coalesce(p_auth, '') !~ '^[A-Za-z0-9_-]{20,24}={0,2}$' then
    raise exception 'invalid_token' using errcode = '22023';
  end if;
  insert into web_push_subscriptions (endpoint, p256dh, auth, member_id, user_id, business_id, branch_id, language, device_label)
  values (p_endpoint, p_p256dh, p_auth, m.id, m.user_id, m.business_id,
          case when p_branch is not null and public.can_use_branch(p_branch) then p_branch end,
          case when p_language in ('en', 'ar', 'hi', 'ur', 'es', 'fr', 'pt') then p_language else 'en' end,
          nullif(left(btrim(coalesce(p_label, '')), 80), ''))
  on conflict (endpoint) do update set
    p256dh = excluded.p256dh, auth = excluded.auth, member_id = excluded.member_id, user_id = excluded.user_id,
    business_id = excluded.business_id, branch_id = excluded.branch_id, language = excluded.language,
    device_label = excluded.device_label, last_used_at = now();
  -- At most 20 browsers per person: the ones not seen for longest go first.
  delete from web_push_subscriptions s
  where s.member_id = m.id
    and s.id not in (select x.id from web_push_subscriptions x where x.member_id = m.id order by x.last_used_at desc limit 20);
end;
$$;

-- Turning notifications off on this browser, or signing out of it.
create function public.unregister_web_push(p_endpoint text) returns void
language sql security definer set search_path = public as $$
  delete from web_push_subscriptions where endpoint = p_endpoint and user_id = auth.uid()
$$;

-- "Send Me A Test": one notification to this browser only, in the person's language, sent at once (not on the next
-- minute's run). It is not listed among the person's alerts (read and gone in 10 minutes). Once per 10 seconds.
create function public.send_test_push(p_endpoint text) returns void
language plpgsql security definer set search_path = public as $$
declare
  s web_push_subscriptions;
begin
  select * into s from web_push_subscriptions where endpoint = p_endpoint and user_id = auth.uid();
  if s.id is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if exists (select 1 from notifications n where n.member_id = s.member_id and n.type = 'push_test'
             and n.created_at > now() - interval '10 seconds') then
    return;
  end if;
  insert into notifications (business_id, branch_id, member_id, type, title, body, data, read_at, expires_at)
  values (s.business_id, s.branch_id, s.member_id, 'push_test', 'Test notification', 'Notifications are on for this device.',
          jsonb_build_object('endpoint', s.endpoint), now(), now() + interval '10 minutes');
  perform public.dispatch_push();
end;
$$;

-- Who the Home card is for: the people who get "New online booking" alerts at this branch (the front desk, or the
-- owner when no front desk login works there), as notify() picks them for on_booking_created.
create function public.gets_online_booking_alerts(p_branch uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from members m join branches b on b.business_id = m.business_id and b.id = p_branch
    where m.user_id = auth.uid() and m.active
      and (
        (m.role = 'cashier' and exists (select 1 from member_branches mb where mb.member_id = m.id and mb.branch_id = b.id))
        or (m.role = 'owner' and not exists (
              select 1 from members c join member_branches cb on cb.member_id = c.id and cb.branch_id = b.id
              where c.business_id = b.business_id and c.active and c.role = 'cashier'))
      )
  )
$$;

revoke execute on function public.web_push_endpoint_ok(text) from public, anon, authenticated;
revoke execute on function public.register_web_push(uuid, uuid, text, text, text, text, text) from public, anon;
revoke execute on function public.unregister_web_push(text) from public, anon;
revoke execute on function public.send_test_push(text) from public, anon;
revoke execute on function public.gets_online_booking_alerts(uuid) from public, anon;
grant execute on function public.register_web_push(uuid, uuid, text, text, text, text, text), public.unregister_web_push(text),
  public.send_test_push(text), public.gets_online_booking_alerts(uuid) to authenticated;

-- The push sender's batch also gives each person's browsers (`web`, at the end so the send-push that is live now keeps
-- working until the new one is published). A test goes only to its own browser, never to the person's phones.
-- Otherwise exactly as 20261214000156_push_language.sql.
drop function public.claim_pending_push(int);

create function public.claim_pending_push(p_limit int default 300)
returns table (id uuid, member_id uuid, type text, title text, body text, entity_type text, entity_id uuid, tokens text[],
               data jsonb, language text, currency text, timezone text, web jsonb)
language sql volatile security definer set search_path = public as $$
  with taken as (
    update notifications n set pushed_at = now()
    where n.id in (select x.id from notifications x
                   where x.pushed_at is null and x.created_at > now() - interval '1 day'
                   order by x.created_at limit greatest(p_limit, 1) for update skip locked)
    returning n.id, n.member_id, n.type, n.title, n.body, n.entity_type, n.entity_id, n.created_at, n.data
  )
  select t.id, t.member_id, t.type, t.title, t.body, t.entity_type, t.entity_id,
         case when t.type = 'push_test' then '{}'::text[]
              else coalesce((select array_agg(p.token order by p.token) from push_tokens p where p.member_id = t.member_id), '{}') end,
         coalesce(t.data, '{}'::jsonb),
         coalesce(
           (select ms.language from member_seen ms where ms.member_id = t.member_id
              and ms.language in ('en', 'ar', 'hi', 'ur', 'es', 'fr', 'pt')),
           (select u.raw_user_meta_data ->> 'language' from members mm join auth.users u on u.id = mm.user_id
            where mm.id = t.member_id and u.raw_user_meta_data ->> 'language' in ('en', 'ar', 'hi', 'ur', 'es', 'fr', 'pt')),
           'en'),
         b.currency, b.timezone,
         coalesce((select jsonb_agg(jsonb_build_object('endpoint', w.endpoint, 'p256dh', w.p256dh, 'auth', w.auth) order by w.created_at)
                   from web_push_subscriptions w
                   where w.member_id = t.member_id
                     and (t.type <> 'push_test' or w.endpoint = t.data ->> 'endpoint')), '[]'::jsonb)
  from taken t
  left join members m on m.id = t.member_id
  left join businesses b on b.id = m.business_id
  order by t.created_at
$$;
revoke execute on function public.claim_pending_push(int) from public, anon, authenticated;
grant execute on function public.claim_pending_push(int) to service_role;
