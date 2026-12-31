-- The salon's logo as a round profile picture (the owner's logo brief, 16 Dec 2026): Home, More and Your Profile show
-- the logo filling a circle, cut the way the owner chose in a crop step and saved as a 512 × 512 square. Receipts keep
-- the whole logo (logo_path, unchanged). The branch now keeps three pictures of one logo:
--   logo_path         the whole logo, receipt size (as before; receipts and the booking page);
--   logo_square_path  the owner's crop, 512 × 512 (the circles; null for logos uploaded before this, which are shown
--                     centred until the owner crops them);
--   logo_source_path  the picture as picked, up to 1600 px, so the owner can crop again later without uploading again
--                     (null for older logos: the crop then starts from logo_path).
-- No existing row changes: both new columns start empty. Old files are never deleted.

alter table public.branches add column logo_square_path text, add column logo_source_path text;

-- The logo's three pictures together. p_logo given: a new logo (its receipt picture, its source and the crop).
-- p_logo null: the same logo cut again (only p_square). Every path must be a file this salon uploaded. Owner.
create function public.save_branch_logo(p_branch uuid, p_square text, p_logo text default null, p_source text default null)
returns void
language plpgsql security definer set search_path = public as $$
declare
  m members := public.require_member(p_branch, array['owner']::member_role[]);
  p text;
begin
  if p_square is null then
    raise exception 'logo_missing' using errcode = '22023';
  end if;
  foreach p in array array_remove(array[p_square, p_logo, p_source], null) loop
    if split_part(p, '/', 1) <> m.business_id::text
       or not exists (select 1 from storage.objects o where o.bucket_id = 'logos' and o.name = p) then
      raise exception 'logo_missing' using errcode = '22023';
    end if;
  end loop;
  if p_logo is null then
    if not exists (select 1 from branches where id = p_branch and logo_path is not null) then
      raise exception 'logo_missing' using errcode = '22023';
    end if;
    update branches set logo_square_path = p_square where id = p_branch;
    perform public.write_audit(m.business_id, p_branch, m.id, 'update', 'branch', p_branch, 'Cropped the salon logo again');
  else
    update branches set logo_path = p_logo, logo_square_path = p_square, logo_source_path = p_source where id = p_branch;
    perform public.write_audit(m.business_id, p_branch, m.id, 'update', 'branch', p_branch, 'Put a new salon logo');
  end if;
end;
$$;
revoke execute on function public.save_branch_logo(uuid, text, text, text) from public, anon;

-- As before, plus: a logo put on (or taken off) this older way drops the crop and source of the logo before it, so
-- the circles never show an earlier logo.
create or replace function public.set_branch_logo(p_branch uuid, p_path text) returns void
language plpgsql security definer set search_path = public as $$
declare
  m members := public.require_member(p_branch, array['owner']::member_role[]);
begin
  if p_path is not null and (split_part(p_path, '/', 1) <> m.business_id::text
     or not exists (select 1 from storage.objects o where o.bucket_id = 'logos' and o.name = p_path)) then
    raise exception 'logo_missing' using errcode = '22023';
  end if;
  update branches set logo_path = p_path, logo_square_path = null, logo_source_path = null where id = p_branch;
  perform public.write_audit(m.business_id, p_branch, m.id, 'update', 'branch', p_branch,
    case when p_path is null then 'Took the logo off receipts' else 'Put a logo on receipts' end);
end;
$$;
