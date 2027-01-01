-- The Safe Way, file 2 of 2: closes the old ways. Only after the new app is live.
--   No new copy, no number of a paper, no new allergy text for a person, and a mark on a customer only with a reason from the list.
-- What is saved stays as it is: nothing is changed or deleted here. Pets keep their own "Allergies".

-- Changes a few lines of long functions that are already live: (function, old text, new text, old, new, ...). It stops the
-- migration if an old text is not there exactly once, so the change is seen here line by line and never made to a
-- different version.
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
  -- A function that gives one more column has to be made again; who may call it is set again below.
  if v_def like '%/* one more column */%' then
    execute 'drop function ' || p_fn::regprocedure;
  end if;
  execute v_def;
end;
$patch$;

-- ── 1. No new health text about a person, and no old warning lost ────────────────────────────────────────────────────────────────
create function public.customer_no_health() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(current_setting('saloqo.keep_customer', true), '') = '1' then
    return new;   -- two customers become one: both old texts stay
  end if;
  if (nullif(btrim(new.allergies), '') is not null and (tg_op = 'INSERT' or new.allergies is distinct from old.allergies))
     or ('allergy' = any (new.risk_flags) and (tg_op = 'INSERT' or not 'allergy' = any (old.risk_flags))) then
    raise exception 'allergies_closed' using errcode = '22023';
  end if;
  -- An old note, or its alert alone, goes only when a product to avoid is written: also from an app that was still open, or a
  -- direct change. A customer deleted on request takes everything along. Qatar writes no products, so nothing waits there.
  if tg_op = 'UPDATE' and nullif(btrim(new.avoid_products), '') is null and new.deleted_at is null
     and ((old.allergies is not null and nullif(btrim(new.allergies), '') is null)
          or ('allergy' = any (old.risk_flags) and not coalesce('allergy' = any (new.risk_flags), false)))
     and (select country_code from businesses where id = new.business_id) is distinct from 'QA' then
    raise exception 'avoid_first' using errcode = '22023';
  end if;
  return new;
end;
$$;
create trigger customers_no_health before insert or update of allergies, risk_flags on public.customers
  for each row execute function public.customer_no_health();
revoke execute on function public.customer_no_health() from public, anon, authenticated;

-- A file from another app: the column stays out.
select pg_temp.patch('public.import_customer(public.imports,uuid,integer,jsonb)',
  $o$  v_allergies text := case when v_country <> 'QA' then nullif(btrim(coalesce(r ->> 'allergies', '')), '') end;$o$,
  $n$  v_allergies text;   -- never from a file any more$n$);

-- Undo of an import leaves an old allergy note, and its alert, where they are.
select pg_temp.patch('public.import_undo(uuid)',
  $o$      risk_flags = case when md5(allergies) = f.filled ->> 'allergies' and f.filled @> '{"flag": true}'
                        then array_remove(risk_flags, 'allergy') else risk_flags end,
      allergies = case when md5(allergies) = f.filled ->> 'allergies' then null else allergies end,
$o$, '');

-- ── 2. Marks on customers: a reason from the list ───────────────────────────────────────────────────────────────────
-- "not valid": a text written before today stays; every new one is checked.
alter table public.customer_flags add constraint customer_flags_reason_list
  check (reason in ('missed_visits', 'late_cancellation', 'other')) not valid;
select pg_temp.patch('public.set_customer_flag(uuid,uuid,text,text)',
  $o$  if char_length(v_reason) > 200 then
    raise exception 'too_long' using errcode = '22023';
  end if;
$o$, $n$  if v_reason not in ('missed_visits', 'late_cancellation', 'other') then
    raise exception 'reason_from_list' using errcode = '22023';
  end if;
$n$,
  $o$c.name || ' (' || v_reason || ')',$o$, $n$c.name || ' (' || replace(v_reason, '_', ' ') || ')',$n$);
-- The history says "missed visits" in words, so a customer deleted on request loses the words there too.
select pg_temp.patch('public.forget_flags(uuid,uuid)',
  $o$summary = replace(summary, coalesce(before ->> 'reason', after ->> 'reason'), '—'),$o$,
  $n$summary = replace(replace(summary, coalesce(before ->> 'reason', after ->> 'reason'), '—'), replace(coalesce(before ->> 'reason', after ->> 'reason'), '_', ' '), '—'),$n$);

-- ── 3. Papers: no copy, no number ───────────────────────────────────────────────────────────────────────────────────
drop policy "documents by login type: upload" on storage.objects;
create or replace function public.attach_document_evidence(p_document uuid, p_path text) returns void
language plpgsql security definer set search_path = public as $$
begin
  raise exception 'papers_closed' using errcode = '22023';
end;
$$;
create or replace function public.attach_wps_evidence(p_line uuid, p_path text) returns void
language plpgsql security definer set search_path = public as $$
begin
  raise exception 'papers_closed' using errcode = '22023';
end;
$$;
select pg_temp.patch('public.sign_hygiene_log(jsonb)',
  $o$  foreach k in array$o$, $n$  if v_path is not null then
    raise exception 'papers_closed' using errcode = '22023';
  end if;
  foreach k in array$n$);
select pg_temp.patch('public.save_document(jsonb)',
  $o$  if v_type is null or v_holder not in$o$, $n$  if nullif(btrim(p ->> 'number'), '') is not null then
    raise exception 'papers_closed' using errcode = '22023';
  end if;
  if v_type is null or v_holder not in$n$);
select pg_temp.patch('public.update_document(jsonb)',
  $o$  if v_expires < v_issued then$o$, $n$  if nullif(btrim(p ->> 'number'), '') is not null and btrim(p ->> 'number') is distinct from d.number then
    raise exception 'papers_closed' using errcode = '22023';
  end if;
  if v_expires < v_issued then$n$);

-- The kind message to salons with old copies: 30 days from today. After it nothing is deleted by itself.
update public.platform_settings set papers_until = (now() at time zone 'Asia/Dubai')::date + 30 where id;
