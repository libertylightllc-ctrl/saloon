import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { keys } from '@/features/live/useLiveSync';
import { APPOINTMENT_SELECT, type Appointment } from '@/features/queue/api';
import type { Tables } from '@/lib/database.types';
import { supabase } from '@/lib/supabase';

import { isPrefixedNo, parseCustomerNo } from './number';

export type Customer = Tables<'customers'>;

/** What a search looks for: a PostgREST "or" filter, and the customer number the text may mean. */
export interface CustomerFind {
  or: string;
  number: number | null;
}

/**
 * What a search looks for: a name, or a phone whatever its spacing or leading 0 ("050 123 4567" and "501234567" find
 * "+971 50 123 4567"; F1), or a customer number (H 27): "C-0042" and "c42" only the number; "0042" and "42" the number
 * too.
 */
export function customerSearch(term: string): CustomerFind {
  const number = parseCustomerNo(term);
  const byNumber = number === null ? [] : [`number.eq.${number}`];
  if (isPrefixedNo(term)) return { or: byNumber.join(','), number };
  const digits = term.replace(/\D/g, '').replace(/^0+/, '');
  if (/^[\d\s+()-]+$/.test(term) && digits.length >= 3) {
    return { or: [`phone_digits.ilike.%${digits}%`, ...byNumber].join(','), number };
  }
  const like = `%${term.replace(/[%_,()]/g, ' ')}%`;
  return { or: [`name.ilike.${like}`, `phone.ilike.${like}`, ...byNumber].join(','), number };
}

/** The customer a number names first in the results (once). */
export function putFirst<T extends { id: string }>(rows: T[], first: T | null | undefined): T[] {
  if (!first) return rows;
  return [first, ...rows.filter((r) => r.id !== first.id)];
}

/**
 * The customer a searched number names now, read from the book: a merged customer's number finds the one kept
 * (customer_by_number). Null when there is none, or the search is not a number.
 */
export async function customerForNumber(
  branchId: string | undefined,
  number: number | null,
  rows: Customer[],
): Promise<Customer | null> {
  if (number === null || !branchId) return null;
  const { data: id, error } = await supabase.rpc('customer_by_number', {
    p_branch: branchId,
    p_number: number,
  });
  if (error || !id) return null;
  const seen = rows.find((r) => r.id === id);
  if (seen) return seen;
  const { data } = await supabase.from('customers').select('*').eq('id', id).maybeSingle();
  return data;
}

/** Search the book (100 at most), most recent visit first; the customer a typed number names comes first. */
export function useCustomers(
  businessId: string,
  search: string,
  enabled = true,
  branchId?: string,
) {
  const term = search.trim();
  return useQuery({
    enabled,
    queryKey: [...keys.customers(businessId), 'list', term, branchId ?? ''],
    queryFn: async (): Promise<Customer[]> => {
      let query = supabase.from('customers').select('*').eq('business_id', businessId);
      const find = term ? customerSearch(term) : null;
      if (find) query = query.or(find.or);
      const { data, error } = await query
        .order('last_visit_at', { ascending: false, nullsFirst: false })
        .limit(100);
      if (error) throw error;
      return putFirst(data, await customerForNumber(branchId, find?.number ?? null, data));
    },
  });
}

export function useCustomer(businessId: string, id: string | undefined) {
  return useQuery({
    enabled: Boolean(id),
    queryKey: [...keys.customers(businessId), 'one', id],
    queryFn: async () => {
      const [customer, sales, appointments, closed, notes] = await Promise.all([
        // A link to a customer that no longer exists (or another salon's) finds nothing: shown as "no longer exists".
        supabase.from('customers').select('*').eq('id', id!).maybeSingle(),
        supabase
          .from('sales')
          .select('id, number, receipt_no, total_minor, business_date, status, created_at, sale_lines(kind, name_snapshot, pets(name), employees(full_name))')
          .eq('customer_id', id!)
          .order('created_at', { ascending: false })
          .limit(20),
        supabase
          .from('appointments')
          .select(APPOINTMENT_SELECT)
          .eq('customer_id', id!)
          .in('status', ['booked', 'waiting', 'in_progress'])
          .order('scheduled_at'),
        // No-shows, and visits completed without a bill (completed and no sale).
        supabase
          .from('appointments')
          .select(APPOINTMENT_SELECT)
          .eq('customer_id', id!)
          .or('status.eq.no_show,and(status.eq.completed,sale_id.is.null)')
          .order('scheduled_at', { ascending: false })
          .limit(40),
        supabase
          .from('customer_notes')
          .select('id, note, author_name, created_at')
          .eq('customer_id', id!)
          .order('created_at', { ascending: false }),
      ]);
      for (const r of [customer, sales, appointments, closed, notes]) if (r.error) throw r.error;
      const past = (closed.data ?? []) as unknown as Appointment[];
      return {
        customer: customer.data,
        sales: sales.data ?? [],
        open: (appointments.data ?? []) as unknown as Appointment[],
        noShows: past.filter((a) => a.status === 'no_show'),
        noBill: past
          .filter((a) => a.status === 'completed')
          .map((a) => ({ id: a.id, scheduled_at: a.scheduled_at, pet: a.pets?.name ?? null, services: a.appointment_services.map((s) => s.name_snapshot) })),
        serviceNotes: (notes.data ?? []) as ServiceNote[],
      };
    },
  });
}

/** "Haircut, Shave · Adam": what a sale was for and who did it, each once (owner, 30 Dec 2026). */
export function visitWork(lines: readonly { kind: string; name_snapshot: string; employees: { full_name: string } | null }[]): string {
  const services = lines.filter((l) => l.kind === 'service');
  const named = services.length ? services : lines;
  const once = (names: (string | undefined)[]) => [...new Set(names.filter(Boolean))].join(', ');
  return [once(named.map((l) => l.name_snapshot)), once(named.map((l) => l.employees?.full_name))].filter(Boolean).join(' · ');
}

/** "Rex, Bella": the pets a sale was for, each once; nothing for people. */
export const petNames = (lines: readonly { pets: { name: string } | null }[]): string =>
  [...new Set(lines.flatMap((l) => (l.pets ? [l.pets.name] : [])))].join(', ');

export interface CustomerInput {
  id?: string;
  name: string;
  phone: string | null;
  preferences: string | null;
  notes: string | null;
  risk_flags: string[];
  marketing_opt_in?: boolean;
  email?: string | null;
  /** Day and month only: '1904-04-23'. */
  birthday?: string | null;
  /** The product, not the reason. Not for salons in Qatar. */
  avoid_products?: string | null;
  tags?: string[];
}

export function useSaveCustomer(businessId: string) {
  const client = useQueryClient();
  return useMutation({
    /** The customer saved, with the number the salon gave her (H 27). */
    mutationFn: async ({
      id,
      ...input
    }: CustomerInput): Promise<{ id: string; number: number | null }> => {
      if (id) {
        const { data, error } = await supabase
          .from('customers')
          .update(input)
          .eq('id', id)
          .select('id, number')
          .single();
        if (error) throw error;
        return data;
      }
      const { data, error } = await supabase
        .from('customers')
        .insert({ ...input, business_id: businessId })
        .select('id, number')
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => client.invalidateQueries({ queryKey: keys.customers(businessId) }),
  });
}

/** A short note on a client's visits (colour formula, what was done), with who wrote it. */
export interface ServiceNote {
  id: string;
  note: string;
  author_name: string;
  created_at: string;
}

/** A row of the customer list: the book's own rows, or a stylist's own clients (no no-show count, no number). */
export type ListCustomer = Pick<
  Customer,
  | 'id'
  | 'name'
  | 'phone'
  | 'visit_count'
  | 'last_visit_at'
  | 'preferences'
  | 'risk_flags'
  | 'no_show_count'
> & {
  number?: number | null;
};

/**
 * A stylist's own clients (B2): customers they served or are booked with, at any time. Phone numbers only when the
 * owner's "Stylists see phone numbers" is on (the server leaves them out otherwise, and searches by name only).
 */
export function useMyClients(businessId: string, branchId: string, search: string, enabled = true) {
  const term = search.trim();
  return useQuery({
    enabled,
    queryKey: [...keys.customers(businessId), 'mine', branchId, term],
    queryFn: async (): Promise<ListCustomer[]> => {
      const { data, error } = await supabase.rpc('my_clients', {
        p_branch: branchId,
        p_search: term || undefined,
      });
      if (error) throw error;
      return (data ?? []).map((c) => ({ ...c, risk_flags: c.risk_flags ?? [], no_show_count: 0 }));
    },
  });
}

/** One client as a stylist sees them: name, phone (when allowed), preferences, warnings, service notes, their visits. */
export interface ClientCard {
  customer: {
    id: string;
    name: string;
    phone: string | null;
    preferences: string | null;
    risk_flags: string[];
    /** Release 5. The email only when the stylist may see phones; the birthday only for the book's users. */
    email?: string | null;
    birthday?: string | null;
    /** An old allergy text; nobody can write a new one. */
    allergies?: string | null;
    avoid_products?: string | null;
    tags?: string[] | null;
    visit_count: number;
    last_visit_at: string | null;
  };
  service_notes: ServiceNote[];
  visits: {
    id: string;
    number: number;
    receipt_no?: string | null;
    business_date: string;
    created_at: string;
    status: string;
    services: string[] | null;
    /** The pets it was for (Release 6). */
    pets?: string[] | null;
  }[];
  upcoming: { id: string; scheduled_at: string; status: string; pet?: string | null }[];
  /** Completed without a bill (from migration 242 on). */
  no_bill_visits?: NoBillVisit[];
}

export interface NoBillVisit {
  id: string;
  scheduled_at: string;
  pet: string | null;
  services: string[] | null;
}

export function useClientCard(businessId: string, branchId: string, id: string | undefined) {
  return useQuery({
    enabled: Boolean(id),
    queryKey: [...keys.customers(businessId), 'card', branchId, id],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('client_card', {
        p_branch: branchId,
        p_customer: id!,
      });
      if (error) throw error;
      return data as unknown as ClientCard;
    },
  });
}

export function useAddServiceNote(businessId: string, branchId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: { customerId: string; note: string }) => {
      const { error } = await supabase.rpc('add_service_note', {
        p_branch: branchId,
        p_customer: input.customerId,
        p_note: input.note,
      });
      if (error) throw error;
    },
    onSuccess: () => client.invalidateQueries({ queryKey: keys.customers(businessId) }),
  });
}

/** Owner and manager: the duplicate's sales, bookings and notes move to the one kept, and it leaves the book. */
export function useMergeCustomers(businessId: string, branchId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: { keep: string; drop: string }) => {
      const { data, error } = await supabase.rpc('merge_customers', {
        p_branch: branchId,
        p_keep: input.keep,
        p_drop: input.drop,
      });
      if (error) throw error;
      return data as { customer_id: string; sales_moved: number; visits_moved: number };
    },
    onSuccess: () => client.invalidateQueries({ queryKey: keys.customers(businessId) }),
  });
}

/** Owner only, with a reason: the personal details go; sales stay (as "Deleted customer"), so the books do not change. */
export function useDeleteCustomer(businessId: string, branchId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: { id: string; reason: string }) => {
      const { error } = await supabase.rpc('delete_customer', {
        p_branch: branchId,
        p_customer: input.id,
        p_reason: input.reason,
      });
      if (error) throw error;
    },
    onSuccess: () => client.invalidateQueries({ queryKey: keys.customers(businessId) }),
  });
}
