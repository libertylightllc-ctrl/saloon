-- Capital letters (the owner's brief of 13 Dec 2026, approved with fixes the same day). Two changes, both copies of the
-- functions as they were, with only these words changed:
-- 1. The starter categories a NEW salon gets read in capitals: Lashes & Brows, Skincare & Facials, Waxing & Threading,
--    Spa & Massage (from 20261023000063_salon_types_at_work.sql). Only the setup of a new salon calls this, so the
--    categories existing salons already have are not touched.
-- 2. The phone reminder that the free time is ending names the menu as the app now shows it: More → Plan & Billing
--    (from 20261025000066_free_period_pilot.sql).

CREATE OR REPLACE FUNCTION public.seed_mode_catalogue(p_business uuid, p_branch uuid, p_mode salon_mode)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  -- [category, icon]
  cats jsonb := case p_mode
    when 'gents' then '[["Hair","scissors"],["Beard","brush"],["Colour","palette"],["Face","face"],["Massage","massage"]]'
    when 'unisex' then '[["Hair","scissors"],["Colour","palette"],["Beard","brush"],["Nails","hand"],["Treatments","sparkles"]]'
    when 'wellness' then '[["Nails","hand"],["Lashes & Brows","sparkles"],["Skincare & Facials","face"],["Massage","massage"],["Waxing","feather"]]'
    else '[["Hair","scissors"],["Colour","palette"],["Nails","hand"],["Facial","sparkles"],["Makeup","brush"],["Waxing & Threading","feather"],["Spa & Massage","flower"],["Bridal","gem"]]'
  end;
  -- [item, unit]
  items jsonb := case p_mode
    when 'gents' then '[["Blades","pcs"],["Shaving Foam","ml"],["Hair Oil","ml"],["Developer 20 Vol","ml"],["Beard Color","ml"],["Hair Color","ml"],["Gloves","pairs"],["Neck strips","pcs"],["Tissues","pcs"]]'
    when 'unisex' then '[["Neck strips","pcs"],["Styling cream","ml"],["Heat spray","ml"],["Hair Color","ml"],["Developer 20 Vol","ml"],["Gloves","pairs"],["Nail polish","ml"],["Face masks","pcs"]]'
    when 'wellness' then '[["Nail polish","ml"],["Gel polish","ml"],["Lash lift kit","pcs"],["Brow tint","ml"],["Face masks","pcs"],["Cleanser","ml"],["Massage oil","ml"],["Wax","g"],["Gloves","pairs"]]'
    else '[["Styling cream","ml"],["Heat spray","ml"],["Hair Color","ml"],["Developer 20 Vol","ml"],["Gloves","pairs"],["Nail polish","ml"],["Gel polish","ml"],["Face masks","pcs"],["Thread","pcs"],["Wax","g"],["Black soap","g"],["Massage oil","ml"]]'
  end;
  -- [service, category, price in AED fils (converted to the salon's currency), minutes, requires_room, patch_test, [[item, qty], ...]]
  svcs jsonb := case p_mode
    when 'gents' then '[
      ["Haircut","Hair",2500,30,false,false,[["Neck strips",1]]],
      ["Shave","Beard",1500,15,false,false,[["Blades",1],["Shaving Foam",10]]],
      ["Beard Trim","Beard",1000,15,false,false,[["Neck strips",1]]],
      ["Beard Color","Colour",4500,30,false,false,[["Beard Color",20],["Developer 20 Vol",20],["Gloves",1]]],
      ["Hair Color","Colour",8000,45,false,true,[["Hair Color",40],["Developer 20 Vol",40],["Gloves",1]]],
      ["Facial","Face",6000,40,false,false,[["Tissues",4]]],
      ["Head Massage","Massage",3500,20,false,false,[["Hair Oil",15]]]]'
    when 'unisex' then '[
      ["Men''s Haircut","Hair",3500,30,false,false,[["Neck strips",1]]],
      ["Women''s Haircut","Hair",8000,45,false,false,[["Styling cream",5]]],
      ["Blow-dry","Hair",6000,40,false,false,[["Heat spray",5]]],
      ["Hair Color","Colour",15000,75,false,true,[["Hair Color",50],["Developer 20 Vol",50],["Gloves",1]]],
      ["Beard Trim","Beard",2000,15,false,false,[["Neck strips",1]]],
      ["Manicure","Nails",6000,40,false,false,[["Nail polish",2]]],
      ["Facial","Treatments",12000,45,false,false,[["Face masks",1]]]]'
    when 'wellness' then '[
      ["Manicure","Nails",7000,40,false,false,[["Nail polish",2]]],
      ["Pedicure","Nails",9000,50,false,false,[["Nail polish",2]]],
      ["Gel Nails","Nails",12000,60,false,false,[["Gel polish",3]]],
      ["Lash Lift","Lashes & Brows",15000,60,false,true,[["Lash lift kit",1]]],
      ["Brow Shaping & Tint","Lashes & Brows",8000,30,false,true,[["Brow tint",2]]],
      ["Classic Facial","Skincare & Facials",20000,60,true,false,[["Cleanser",10],["Face masks",1]]],
      ["Swedish Massage","Massage",30000,60,true,false,[["Massage oil",20]]],
      ["Deep Tissue Massage","Massage",35000,60,true,false,[["Massage oil",20]]],
      ["Waxing","Waxing",6000,30,false,false,[["Wax",30],["Gloves",1]]]]'
    else '[
      ["Hair Styling","Hair",15000,60,false,false,[["Styling cream",10]]],
      ["Blow-dry","Hair",8000,45,false,false,[["Heat spray",5]]],
      ["Hair Color","Colour",25000,90,false,true,[["Hair Color",60],["Developer 20 Vol",60],["Gloves",1]]],
      ["Manicure","Nails",7000,40,false,false,[["Nail polish",2]]],
      ["Pedicure","Nails",9000,50,false,false,[["Nail polish",2]]],
      ["Gel Nails","Nails",12000,60,false,false,[["Gel polish",3]]],
      ["Facial & Eye","Facial",18000,60,false,false,[["Face masks",1]]],
      ["Threading","Waxing & Threading",2500,15,false,false,[["Thread",1]]],
      ["Waxing","Waxing & Threading",6000,30,false,false,[["Wax",30]]],
      ["Bridal Makeup","Bridal",95000,120,false,false,[]],
      ["Moroccan Bath","Spa & Massage",22000,60,true,false,[["Black soap",30]]],
      ["Swedish Massage","Spa & Massage",30000,60,true,false,[["Massage oil",20]]]]'
  end;
  c jsonb;
  s jsonb;
  r jsonb;
  i int := 0;
  v_cat uuid;
  v_item uuid;
  v_service uuid;
  v_currency text := (select currency from businesses where id = p_business);
begin
  for c in select * from jsonb_array_elements(cats) loop
    insert into service_categories (business_id, name, icon, sort) values (p_business, c ->> 0, c ->> 1, i);
    i := i + 1;
  end loop;
  for c in select * from jsonb_array_elements(items) loop
    insert into inventory_items (business_id, name, kind, unit, reorder_level)
    values (p_business, c ->> 0, 'consumable', c ->> 1, 0)
    returning id into v_item;
    insert into stock_levels (item_id, branch_id, qty) values (v_item, p_branch, 0);
  end loop;
  for s in select * from jsonb_array_elements(svcs) loop
    select id into v_cat from service_categories where business_id = p_business and name = s ->> 1;
    insert into services (business_id, category_id, name, price_minor, duration_min, requires_room, requires_patch_test)
    values (p_business, v_cat, s ->> 0, public.starter_price((s ->> 2)::bigint, v_currency), (s ->> 3)::int, (s ->> 4)::boolean, (s ->> 5)::boolean)
    returning id into v_service;
    for r in select * from jsonb_array_elements(s -> 6) loop
      select id into v_item from inventory_items where business_id = p_business and name = r ->> 0;
      insert into service_recipe_items (service_id, item_id, qty) values (v_service, v_item, (r ->> 1)::numeric);
    end loop;
  end loop;
  if p_mode = 'ladies' then
    insert into rooms (business_id, branch_id, name, kind) values
      (p_business, p_branch, 'Spa room 1', 'room'), (p_business, p_branch, 'Spa room 2', 'room');
  elsif p_mode = 'wellness' then
    insert into rooms (business_id, branch_id, name, kind) values
      (p_business, p_branch, 'Treatment room 1', 'room'), (p_business, p_branch, 'Treatment room 2', 'room');
  end if;
end;
$function$;

create or replace function public.notify_trials_ending(p_now timestamptz default now()) returns int
language plpgsql security definer set search_path = public as $$
declare
  r record;
  n int := 0;
begin
  if not (select billing_enabled from platform_settings) then
    return 0;
  end if;
  for r in
    select s.business_id, s.free_until, s.free_until - (p_now at time zone b.timezone)::date as days_left
    from subscriptions s join businesses b on b.id = s.business_id
    where s.access_type in ('trial', 'pilot') and not b.is_demo and b.closed_at is null
      and s.free_until - (p_now at time zone b.timezone)::date in (14, 3)
      and (p_now at time zone b.timezone)::time >= '09:00'
      and coalesce(s.paid_until < (p_now at time zone b.timezone)::date, true)
  loop
    n := n + public.notify(r.business_id, null, array['owner']::member_role[], 'trial_ending',
      'Your free time ends in ' || r.days_left || ' days',
      'Choose a plan in More → Plan & Billing to keep saving new work. Nothing is charged unless you choose one; '
        || 'everything saved stays.',
      'plan', null, jsonb_build_object('until', r.free_until, 'days', r.days_left),
      'free:' || r.free_until || ':' || r.days_left);
  end loop;
  return n;
end;
$$;
