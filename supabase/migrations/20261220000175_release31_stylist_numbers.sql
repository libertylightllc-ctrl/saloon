-- Release 3.1, part H item 27 (approved by the owner 20 Dec 2026): the customer's number wherever a customer shows, on
-- stylists' queue and calendar rows too. A stylist can't read the customer book itself, so their rows had no number.
-- Like the Member badge (customer_member_status, 173), this gives everyone who may see customers (owner, manager, front
-- desk, a stylist for their own clients; not the accountant) the number of each customer already on their screen, and
-- nothing else about them: no name, phone or notes. Only customers of the caller's own salon; never signed out.
create function public.customer_numbers(p_branch uuid, p_ids uuid[]) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  m members := public.require_can(p_branch, 'viewCustomers');
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object('customer_id', c.id, 'number', c.number) order by c.number)
    from customers c
    where c.business_id = m.business_id and c.id = any (p_ids) and c.number is not null), '[]'::jsonb);
end;
$$;
revoke execute on function public.customer_numbers(uuid, uuid[]) from public, anon;
grant execute on function public.customer_numbers(uuid, uuid[]) to authenticated;
