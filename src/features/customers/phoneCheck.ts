/**
 * The same phone on two customers (Release 3.1, H 28): while a phone is typed on New Customer or Edit (after a short
 * pause) and again before saving, the book is asked who already has it (customers_with_phone). The form then offers
 * Open Profile, or Save Anyway for a family phone; it never saves past the question without an answer.
 */
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import { useWorkspace } from '@/features/auth/session';
import { keys } from '@/features/live/useLiveSync';
import { normalizePhone } from '@/lib/phone';
import { supabase } from '@/lib/supabase';

export interface PhoneOwner {
  id: string;
  name: string;
  number: number;
}

/** The digits of a phone as it would be saved; null when empty or not a full phone (the form says why on Save). */
export function phoneKey(typed: string, country: string | null | undefined): string | null {
  const result = normalizePhone(typed, country);
  if (!result.ok || !result.phone) return null;
  const digits = result.phone.replace(/\D/g, '');
  return digits.length >= 7 ? digits : null;
}

/** Whether to ask: a full phone, other than the one this customer already has (an edit that keeps it asks nothing). */
export function shouldCheckPhone(
  typed: string,
  saved: string | null | undefined,
  country: string | null | undefined,
): boolean {
  const key = phoneKey(typed, country);
  if (!key) return false;
  return !saved || saved.replace(/\D/g, '') !== key;
}

/** What the form does on Save: save, or stop and ask (someone else has the phone and no Save Anyway for it yet). */
export function phoneVerdict(
  owners: readonly PhoneOwner[],
  key: string | null,
  allowedKey: string | null,
): 'save' | 'ask' {
  return owners.length > 0 && key !== null && key !== allowedKey ? 'ask' : 'save';
}

async function fetchOwners(
  branchId: string,
  phone: string,
  except: string | undefined,
): Promise<PhoneOwner[]> {
  const { data, error } = await supabase.rpc('customers_with_phone', {
    p_branch: branchId,
    p_phone: phone,
    p_except: except,
  });
  if (error) throw error;
  return (data ?? []) as unknown as PhoneOwner[];
}

const PAUSE_MS = 500;

/**
 * Who else has the phone being typed. `owners` follows the typing (after a short pause); `check()` asks for the phone as
 * it is now, for Save.
 */
export function usePhoneOwners({
  phone,
  saved,
  except,
}: {
  phone: string;
  saved?: string | null;
  except?: string;
}) {
  const { business, branch } = useWorkspace();
  const client = useQueryClient();
  const key = shouldCheckPhone(phone, saved, business.country_code)
    ? phoneKey(phone, business.country_code)
    : null;
  const [settled, setSettled] = useState<string | null>(key);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(key), PAUSE_MS);
    return () => clearTimeout(timer);
  }, [key]);
  const queryFor = (k: string) => ({
    queryKey: [...keys.customers(business.id), 'phone', branch.id, k, except ?? ''],
    queryFn: () => fetchOwners(branch.id, `+${k}`, except),
    staleTime: 30_000,
  });
  const live = useQuery({
    ...queryFor(settled ?? ''),
    enabled: Boolean(settled) && settled === key,
  });
  return {
    key,
    owners: key && settled === key ? (live.data ?? []) : [],
    check: async (): Promise<PhoneOwner[]> => (key ? client.fetchQuery(queryFor(key)) : []),
  };
}
