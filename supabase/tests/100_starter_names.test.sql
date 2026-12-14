-- Starter names in the owner's language (Batch 2, item 8; migration 20261214000155): setup sends the names in the
-- owner's language and the new salon's starter list is written in them; an older app (no names), a wrong value or a
-- clash gives the English name as before, so setup never fails on them.
begin;
create extension if not exists pgtap with schema extensions;
select set_config('salon.plan_check', 'off', false);
select plan(14);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at,
                        raw_app_meta_data, raw_user_meta_data)
values
  ('00000000-0000-0000-0000-0000000005a1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'starter-ar@test.local', crypt('pw-12345678', gen_salt('bf')), now(), now(), now(), '{}', '{}'),
  ('00000000-0000-0000-0000-0000000005a2', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'starter-old@test.local', crypt('pw-12345678', gen_salt('bf')), now(), now(), now(), '{}', '{}'),
  ('00000000-0000-0000-0000-0000000005a3', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'starter-bad@test.local', crypt('pw-12345678', gen_salt('bf')), now(), now(), now(), '{}', '{}');

create function pg_temp.as_user(p uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;

-- A ladies salon set up in Arabic.
select pg_temp.as_user('00000000-0000-0000-0000-0000000005a1');
select set_config('t.ar', (create_business(jsonb_build_object(
  'business_name', 'صالون تجربة', 'owner_name', 'Test', 'mode', 'ladies', 'branch_name', 'Main', 'vat_mode', 'off',
  'starter_names', jsonb_build_object(
    'category', jsonb_build_object('Hair', 'شعر', 'Nails', 'أظافر', 'Spa & Massage', 'سبا ومساج'),
    'item', jsonb_build_object('Hair Color', 'صبغة شعر', 'Gloves', 'قفازات', 'Black soap', 'صابون أسود'),
    'service', jsonb_build_object('Hair Color', 'صبغ الشعر', 'Moroccan Bath', 'حمام مغربي', 'Manicure', 'مانيكير'),
    'room', jsonb_build_object('Spa room 1', 'غرفة السبا 1', 'Spa room 2', 'غرفة السبا 2')))) ->> 'business_id'), false);
reset role;

select is((select count(*)::int from services where business_id = current_setting('t.ar')::uuid), 12, 'all 12 starter services are made');
select ok(exists (select 1 from service_categories where business_id = current_setting('t.ar')::uuid and name = 'شعر'),
  'a category in Arabic');
select ok(exists (select 1 from service_categories where business_id = current_setting('t.ar')::uuid and name = 'Makeup'),
  'a category setup sent no name for stays English');
select is((select c.name from services s join service_categories c on c.id = s.category_id
           where s.business_id = current_setting('t.ar')::uuid and s.name = 'حمام مغربي'), 'سبا ومساج',
  'a service in Arabic sits in its category in Arabic');
select is((select c.name from services s join service_categories c on c.id = s.category_id
           where s.business_id = current_setting('t.ar')::uuid and s.name = 'Hair Styling'), 'شعر',
  'an English service still finds its translated category');
select ok((select array_agg(i.name) from services s
             join service_recipe_items r on r.service_id = s.id join inventory_items i on i.id = r.item_id
           where s.business_id = current_setting('t.ar')::uuid and s.name = 'صبغ الشعر')
  @> array['صبغة شعر', 'قفازات', 'Developer 20 Vol'], 'a recipe uses the stock items by their Arabic and English names');
select is((select count(*)::int from services s join service_recipe_items r on r.service_id = s.id
           where s.business_id = current_setting('t.ar')::uuid), 13, 'every recipe line finds its stock item');
select is((select string_agg(name, ', ' order by name) from rooms where business_id = current_setting('t.ar')::uuid),
  'غرفة السبا 1, غرفة السبا 2', 'rooms in Arabic');

-- An older app sends no names: English, as before.
select pg_temp.as_user('00000000-0000-0000-0000-0000000005a2');
select set_config('t.old', (create_business('{"business_name":"Old App Gents","owner_name":"Test","mode":"gents",
  "branch_name":"Main","vat_mode":"off"}') ->> 'business_id'), false);
reset role;
select is((select string_agg(name, ', ' order by sort) from service_categories where business_id = current_setting('t.old')::uuid),
  'Hair, Beard, Colour, Face, Massage', 'no names: the English starter categories');
select is((select count(*)::int from services s join service_recipe_items r on r.service_id = s.id
           where s.business_id = current_setting('t.old')::uuid), 12, 'no names: every recipe line as before');

-- Wrong values and a clash: English for those rows, and setup still succeeds.
select pg_temp.as_user('00000000-0000-0000-0000-0000000005a3');
select set_config('t.bad', (create_business(jsonb_build_object(
  'business_name', 'Bad Names Gents', 'owner_name', 'Test', 'mode', 'gents', 'branch_name', 'Main', 'vat_mode', 'off',
  'starter_names', jsonb_build_object(
    'category', jsonb_build_object('Hair', '   ', 'Beard', 42, 'Colour', repeat('x', 41), 'Face', 'Same', 'Massage', 'same'),
    'item', jsonb_build_object('Blades', 'Same item', 'Tissues', 'SAME ITEM'),
    'service', jsonb_build_object('Shave', jsonb_build_object('a', 1))))) ->> 'business_id'), false);
reset role;
select is((select string_agg(name, ', ' order by sort) from service_categories where business_id = current_setting('t.bad')::uuid),
  'Hair, Beard, Colour, Same, Massage', 'blank, a number, too long and a clash: English');
select ok(exists (select 1 from inventory_items where business_id = current_setting('t.bad')::uuid and name = 'Tissues'),
  'a stock item clashing with another falls back to English');
select ok(exists (select 1 from services where business_id = current_setting('t.bad')::uuid and name = 'Shave'),
  'a service name that is not text stays English');
select is((select count(*)::int from services s join service_recipe_items r on r.service_id = s.id
           where s.business_id = current_setting('t.bad')::uuid), 12, 'every recipe line still finds its item');

select * from finish();
rollback;
