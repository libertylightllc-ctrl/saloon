/**
 * Data requests on a salon's page in the console (still-open brief of 29 Nov 2026, Part 3.2): export all of a salon's
 * data (the same files as its own Backup & recovery), and export or delete one person's data. The server checks that
 * the caller is a platform owner, needs a reason and writes each request in Changes, naming which record, never who.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { businessDate } from '@/lib/dates';
import { fileSlug, shareZip, type CsvCell } from '@/lib/exportFile';
import { supabase } from '@/lib/supabase';
import { backupFiles, tableCsv, type ReadPage } from '@/features/settings/backup';

type Row = Record<string, unknown>;

export type PersonKind = 'customer' | 'staff';
export interface Person {
  kind: PersonKind;
  id: string;
  name: string;
  phone: string | null;
  detail: string;
  erased_at: string | null;
  created_at: string;
}

/** The salon's whole backup, read through the console's export (a reason first, written in Changes), as one ZIP. */
export function useExportSalon() {
  return useMutation({
    mutationFn: async ({ salon, reason, onProgress }: { salon: { business_id: string; name: string }; reason: string; onProgress: (done: number, total: number) => void }) => {
      const { data, error } = await supabase.rpc('admin_export_start', { p_business: salon.business_id, p_reason: reason.trim() });
      if (error) throw error;
      const start = data as unknown as { export_id: string; name: string; timezone: string; branches: string[] };
      const read: ReadPage = async (file, from, branchId) => {
        const page = await supabase.rpc('admin_export_page', { p_export: start.export_id, p_file: file, p_from: from, ...(branchId ? { p_branch: branchId } : {}) });
        if (page.error) throw page.error;
        return (page.data ?? []) as unknown as Row[];
      };
      const files = await backupFiles(salon.business_id, start.branches, onProgress, read);
      await shareZip(`${fileSlug(start.name)}-export-${businessDate(new Date(), start.timezone)}`, files, start.name);
    },
  });
}

/** A salon's customers and staff by name or phone (2 letters or 3 digits at least), the 50 best matches. */
export function usePeople(businessId: string, search: string) {
  const text = search.trim();
  return useQuery({
    queryKey: ['platform', 'people', businessId, text],
    enabled: text.length >= 2,
    queryFn: async (): Promise<Person[]> => {
      const { data, error } = await supabase.rpc('admin_people', { p_business: businessId, p_search: text });
      if (error) throw error;
      return (data ?? []) as Person[];
    },
  });
}

/** Everything the salon holds about one person, one CSV file per kind of record, in a ZIP. */
export function useExportPerson() {
  return useMutation({
    mutationFn: async ({ salon, person, reason }: { salon: { business_id: string; code: string; timezone: string }; person: Person; reason: string }) => {
      const { data, error } = await supabase.rpc('admin_person_export', {
        p_business: salon.business_id,
        p_kind: person.kind,
        p_id: person.id,
        p_reason: reason.trim(),
      });
      if (error) throw error;
      const files: Record<string, CsvCell[][]> = {};
      for (const [name, rows] of Object.entries((data ?? {}) as Record<string, Row[] | null>)) files[name] = tableCsv(rows ?? []);
      await shareZip(`${fileSlug(salon.code)}-${person.kind}-${person.id.slice(0, 8)}-${businessDate(new Date(), salon.timezone)}`, files, person.name);
    },
  });
}

/** Delete one person's personal data (typed DELETE); their sales, bookings, attendance and pay stay. */
export function useErasePerson() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ businessId, person, reason, confirm }: { businessId: string; person: Person; reason: string; confirm: string }) => {
      const { data, error } = await supabase.rpc('admin_person_erase', {
        p_business: businessId,
        p_kind: person.kind,
        p_id: person.id,
        p_reason: reason.trim(),
        p_confirm: confirm.trim(),
      });
      if (error) throw error;
      return data as unknown as { kind: PersonKind; files: number };
    },
    onSettled: () => client.invalidateQueries({ queryKey: ['platform'] }),
  });
}

/** A closed salon's data waiting to be deleted: on which day, and why. Null when none is waiting. */
export interface SalonDeletion {
  delete_on: string;
  source: 'request' | 'retention';
  reason: string | null;
  created_at: string;
  emailed: number;
}

export function useSalonDeletion(businessId: string, closed: boolean) {
  return useQuery({
    queryKey: ['platform', 'salon-deletion', businessId],
    enabled: closed,
    queryFn: async (): Promise<SalonDeletion | null> => {
      const { data, error } = await supabase.rpc('admin_salon_deletion', { p_business: businessId });
      if (error) throw error;
      return (data ?? null) as unknown as SalonDeletion | null;
    },
  });
}

/** Delete a closed salon's data in 30 days (its code typed); its owner is emailed. */
export function useDeleteSalonData() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ businessId, reason, confirm }: { businessId: string; reason: string; confirm: string }) => {
      const { data, error } = await supabase.rpc('admin_delete_salon_data', { p_business: businessId, p_reason: reason.trim(), p_confirm: confirm.trim() });
      if (error) throw error;
      return data as unknown as { delete_on: string; emailed: number };
    },
    onSettled: () => client.invalidateQueries({ queryKey: ['platform'] }),
  });
}

/** Call off a deletion that is waiting. */
export function useKeepSalonData() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ businessId, reason }: { businessId: string; reason: string }) => {
      const { error } = await supabase.rpc('admin_keep_salon_data', { p_business: businessId, p_reason: reason.trim() });
      if (error) throw error;
    },
    onSettled: () => client.invalidateQueries({ queryKey: ['platform'] }),
  });
}
