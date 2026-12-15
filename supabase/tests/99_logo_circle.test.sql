-- The logo as a round profile picture (logo brief, 16 Dec 2026; migration 159): only the owner saves one, with files
-- from their own salon's folder; a new logo sets all three pictures, cropping again changes only the circle; the older
-- set_branch_logo drops the earlier crop. Receipts keep the whole logo.
begin;
create extension if not exists pgtap with schema extensions;
select set_config('salon.plan_check', 'off', false);
select plan(13);
grant execute on function public.branch_today(uuid), public.business_today(uuid), public.unique_business_code(text),
  public.branch_setting(uuid, text, jsonb), public.acct(uuid, text) to authenticated;

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000000159' || n)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated',
       'authenticated', 'circle-' || n || '@test.local', crypt('pw-12345', gen_salt('bf')), now(), now(), now(), '{}', '{}'
from unnest(array['a0', 'b1', 'c2']) n;

create function pg_temp.as_user(p uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function pg_temp.as_service() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  perform set_config('role', 'service_role', true);
end $$;
create function pg_temp.upload(p_name text) returns void language sql as $$
  insert into storage.objects (bucket_id, name, owner_id) values ('logos', p_name, auth.uid()::text)
$$;
create function pg_temp.logo(p_col text) returns text language plpgsql as $$
declare v text;
begin
  execute format('select %I from branches where id = %L', p_col, current_setting('t.br')) into v;
  return v;
end $$;

-- Two salons; the first has a cashier.
select pg_temp.as_user('00000000-0000-0000-0000-0000000159a0');
select set_config('t.b', (create_business('{"business_name":"Circle Salon","owner_name":"Owner","mode":"ladies"}') ->> 'business_id'), false);
select set_config('t.br', (select id::text from branches where business_id = current_setting('t.b')::uuid), false);
select pg_temp.as_user('00000000-0000-0000-0000-0000000159c2');
select set_config('t.b2', (create_business('{"business_name":"Other Salon","owner_name":"Other","mode":"gents"}') ->> 'business_id'), false);
select pg_temp.upload(current_setting('t.b2') || '/theirs.png');
select pg_temp.as_service();
select register_staff_member(jsonb_build_object('business_id', current_setting('t.b'), 'branch_id', current_setting('t.br'),
  'user_id', '00000000-0000-0000-0000-0000000159b1', 'username', 'circlecash', 'display_name', 'Circle Cashier', 'role', 'cashier'));

-- The owner uploads the three pictures of a new logo.
select pg_temp.as_user('00000000-0000-0000-0000-0000000159a0');
select set_config('t.logo', current_setting('t.b') || '/' || current_setting('t.br') || '-11111111.png', false);
select set_config('t.square', current_setting('t.b') || '/' || current_setting('t.br') || '-22222222.png', false);
select set_config('t.source', current_setting('t.b') || '/' || current_setting('t.br') || '-33333333.png', false);
select set_config('t.square2', current_setting('t.b') || '/' || current_setting('t.br') || '-44444444.png', false);
select pg_temp.upload(current_setting('t.logo'));
select pg_temp.upload(current_setting('t.square'));
select pg_temp.upload(current_setting('t.source'));
select pg_temp.upload(current_setting('t.square2'));

-- Not before there is a logo to crop, and only with this salon's own uploaded files.
select throws_ok(format($$ select save_branch_logo('%s', '%s') $$, current_setting('t.br'), current_setting('t.square')),
  '22023', 'logo_missing', 'cropping again needs a logo first');
select throws_ok(format($$ select save_branch_logo('%s', '%s', '%s', '%s') $$, current_setting('t.br'), current_setting('t.square'),
  current_setting('t.logo'), current_setting('t.b') || '/never-uploaded.png'), '22023', 'logo_missing', 'a file that was never uploaded');
select throws_ok(format($$ select save_branch_logo('%s', '%s', '%s') $$, current_setting('t.br'), current_setting('t.b2') || '/theirs.png',
  current_setting('t.logo')), '22023', 'logo_missing', 'or another salon''s file');
select throws_ok(format($$ select save_branch_logo('%s', null, '%s') $$, current_setting('t.br'), current_setting('t.logo')),
  '22023', 'logo_missing', 'a new logo always comes with its crop');

-- A cashier saves none.
select pg_temp.as_user('00000000-0000-0000-0000-0000000159b1');
select throws_ok(format($$ select save_branch_logo('%s', '%s', '%s') $$, current_setting('t.br'), current_setting('t.square'),
  current_setting('t.logo')), '42501', 'not_allowed', 'a cashier saves no logo');

-- The owner's new logo: the three pictures together.
select pg_temp.as_user('00000000-0000-0000-0000-0000000159a0');
select lives_ok(format($$ select save_branch_logo('%s', '%s', '%s', '%s') $$, current_setting('t.br'), current_setting('t.square'),
  current_setting('t.logo'), current_setting('t.source')), 'the owner saves a new logo');
select is(array[pg_temp.logo('logo_path'), pg_temp.logo('logo_square_path'), pg_temp.logo('logo_source_path')],
  array[current_setting('t.logo'), current_setting('t.square'), current_setting('t.source')], 'receipt picture, crop and source kept');

-- Cropped again: only the circle changes.
select lives_ok(format($$ select save_branch_logo('%s', '%s') $$, current_setting('t.br'), current_setting('t.square2')), 'the owner crops it again');
select is(array[pg_temp.logo('logo_path'), pg_temp.logo('logo_square_path'), pg_temp.logo('logo_source_path')],
  array[current_setting('t.logo'), current_setting('t.square2'), current_setting('t.source')], 'only the circle changed');
select pg_temp.as_service();
select is((select count(*)::int from audit_log where business_id = current_setting('t.b')::uuid
  and summary in ('Put a new salon logo', 'Cropped the salon logo again')), 2, 'both written to the salon''s history');
select pg_temp.as_user('00000000-0000-0000-0000-0000000159a0');

-- The older way (Branch Settings before this release) drops the earlier crop; taking the logo off clears all three.
select lives_ok(format($$ select set_branch_logo('%s', '%s') $$, current_setting('t.br'), current_setting('t.logo')), 'a logo put on the older way');
select is(array[pg_temp.logo('logo_square_path'), pg_temp.logo('logo_source_path')], array[null, null]::text[], 'drops the earlier crop');
select set_branch_logo(current_setting('t.br')::uuid, null);
select is(pg_temp.logo('logo_path'), null, 'null takes the logo off');

select * from finish();
rollback;
