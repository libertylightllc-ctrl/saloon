/** What a group booking is made of: who books, each guest, the time and the deposit; what is missing; and saving it. */
import { useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useWorkspace } from '@/features/auth/session';
import { useCatalog } from '@/features/catalog/api';
import { withPerson } from '@/features/catalog/staffPrices';
import type { PickedCustomer } from '@/features/customers/CustomerPicker';
import { useEmployees } from '@/features/queue/api';
import type { DepositMethod } from '@/features/queue/DepositFields';
import { invalidateBookingLists } from '@/features/queue/messageApi';
import { slotAt } from '@/features/queue/StaffSlots';
import { branchToday } from '@/lib/branchDay';
import { isBusinessDate } from '@/lib/dates';
import { sum, type Minor } from '@/lib/money';
import { can } from '@/lib/permissions';
import { useToast } from '@/ui';

import { useGuestTimes, useSaveGuests } from './api';
import { firstName, groupMinutes, guestInput, guestsReady, guestVisit, newGuest, samePerson, TEAM_MOST, type GuestDraft, type GuestHow } from './guests';

export function useGroupBooking() {
  const { t } = useTranslation();
  const router = useRouter();
  const toast = useToast();
  const qc = useQueryClient();
  const params = useLocalSearchParams<{ customer?: string; customerName?: string; date?: string }>();
  const { business, branch, role, rules } = useWorkspace();
  const today = branchToday(business.timezone);
  const settings = branch.settings as Record<string, unknown>;

  const [customer, setCustomer] = useState<PickedCustomer | null>(params.customer ? { id: params.customer, name: params.customerName ?? '' } : null);
  const [guests, setGuests] = useState<GuestDraft[]>([newGuest('1', firstName(params.customerName ?? '')), newGuest('2')]);
  const [made, setMade] = useState(3);
  const [how, setHow] = useState<GuestHow>('together');
  const [date, setDate] = useState(params.date && isBusinessDate(params.date) && params.date >= today ? params.date : today);
  const [time, setTime] = useState<string | undefined>();
  const [deposit, setDeposit] = useState<Minor | null>(Number(settings.default_deposit_minor ?? 0) || null);
  const [method, setMethod] = useState<DepositMethod>('cash');
  const [notes, setNotes] = useState('');
  const [saved, setSaved] = useState<{ id: string; name: string } | null>(null);

  const catalog = useCatalog(business.id);
  const employees = useEmployees(branch.id);
  const services = (catalog.data?.services ?? []).filter((s) => s.status === 'active' && !s.for_pets && s.place !== 'home');
  const visits = guests.map((g) => {
    const priced = services.map((s) => withPerson(s, g.employeeId));
    return { guest: g, services: priced, ...guestVisit(g, priced) };
  });
  const same = samePerson(guests, how);
  const complete = guestsReady(guests) && visits.every((v) => v.its.length > 0);
  const ask = { how, guests: visits.map((v) => guestInput({ ...v.guest, serviceIds: v.its.map((s) => s.id) }, v.addOns)) };
  const times = useGuestTimes(branch.id, date, ask, complete && !same);
  const slot = slotAt(times.data, time) ?? null;
  const save = useSaveGuests(branch.id);

  const change = (key: string, patch: Partial<GuestDraft>) => {
    // A name changes nothing about the time.
    if (Object.keys(patch).some((k) => k !== 'name')) setTime(undefined);
    setGuests((all) => all.map((g) => (g.key === key ? { ...g, ...patch } : g)));
  };
  return {
    branch, today, catalog, employees, services, visits, how, same, complete, date, time, setTime, times, slot,
    deposit, setDeposit, method, setMethod, notes, setNotes, saved, customer, change,
    setCustomer: (c: PickedCustomer | null) => {
      setCustomer(c);
      // Who books is usually the first guest; the name can be changed.
      if (c) setGuests(([first, ...rest]) => [first!.name.trim() ? first! : { ...first!, name: firstName(c.name) }, ...rest]);
    },
    setHow: (h: GuestHow) => {
      setHow(h);
      setTime(undefined);
    },
    setDate: (d: string) => {
      setDate(d);
      setTime(undefined);
    },
    add:
      guests.length < TEAM_MOST
        ? () => {
            setTime(undefined);
            setGuests([...guests, newGuest(String(made))]);
            setMade(made + 1);
          }
        : undefined,
    remove:
      guests.length > 2
        ? (key: string) => {
            setTime(undefined);
            setGuests(guests.filter((g) => g.key !== key));
          }
        : undefined,
    minutes: groupMinutes(visits.map((v) => v.minutes), how),
    price: sum(visits.map((v) => v.price)),
    ready: Boolean(customer) && complete && !same && slot !== null,
    busy: save.isPending,
    error: save.error,
    close: () => router.back(),
    submit: () => {
      if (!customer || !slot) return;
      save.mutate(
        { ...ask, customer_id: customer.id, scheduled_at: slot.starts_at, notes: notes.trim() || null, deposit_minor: deposit ?? 0, deposit_method: deposit ? method : null },
        {
          onSuccess: ({ ids }) => {
            invalidateBookingLists(qc, branch.id);
            if (can(role, 'customerContacts', rules)) return setSaved({ id: ids[0]!, name: customer.name });
            toast(t('queue.toast.booked', { name: customer.name }));
            router.back();
          },
          onError: () => setTime(undefined),
        },
      );
    },
  };
}
