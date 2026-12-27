/**
 * What a service's form saves after the service itself, as it needs the service's id: a pet service's size prices, the
 * add-ons, the prices by person and the free time inside it (Release 7). Only what was changed here is sent.
 */
import { useState } from 'react';

import { useWorkspace } from '@/features/auth/session';
import { useSaveAddOns, useSaveFreeTime, useSaveSizePrices, useSaveStaffPrices, type Service } from '@/features/catalog/api';
import { freeDraftOf, freeProblem, type FreeTimeDraft } from '@/features/catalog/freeTime';
import type { StaffPrice } from '@/features/catalog/staffPrices';
import { useLocked } from '@/features/plan/locks';

import { draftProblem, draftsInput, draftsOf, type GroupDraft } from './addOnDrafts';
import { petPricesInput, type PetPrices } from './petPrices';

export function useServiceExtras(existing: Service | undefined, minutes: number, forPets: boolean) {
  const { business } = useWorkspace();
  const saveSizes = useSaveSizePrices(business.id);
  const saveAddOns = useSaveAddOns(business.id);
  const savePeople = useSaveStaffPrices(business.id);
  const saveFree = useSaveFreeTime(business.id);
  const [changedFree, setFree] = useState<FreeTimeDraft | null>(null);
  const [changedAddOns, setAddOns] = useState<GroupDraft[] | null>(null);
  const [changedPeople, setPeople] = useState<StaffPrice[] | null>(null);
  const locked = useLocked();
  const peopleLocked = locked('staff_prices');
  const freeLocked = locked('free_time');
  const free = changedFree ?? freeDraftOf(existing);
  const addOns = changedAddOns ?? draftsOf(existing?.options);
  const people = changedPeople ?? existing?.staff_prices ?? [];

  return {
    addOns,
    setAddOns,
    people,
    setPeople,
    free,
    setFree,
    /** Every add-on and the free time can be saved. */
    ok: addOns.every((g) => draftProblem(g) === null) && (forPets || freeLocked || freeProblem(free, minutes) === null),
    pending: saveSizes.isPending || saveAddOns.isPending || savePeople.isPending || saveFree.isPending,
    error: saveSizes.error ?? saveAddOns.error ?? savePeople.error ?? saveFree.error,
    /** One after the other; throws at the first that fails, and the next Save sends them again. */
    save: async (serviceId: string, prices: PetPrices | null) => {
      if (forPets && prices) await saveSizes.mutateAsync({ service_id: serviceId, ...petPricesInput(prices) });
      if (changedAddOns) await saveAddOns.mutateAsync({ service_id: serviceId, groups: draftsInput(changedAddOns) });
      if (changedPeople && !forPets && !peopleLocked) await savePeople.mutateAsync({ service_id: serviceId, rows: changedPeople });
      if (changedFree && !forPets && !freeLocked) await saveFree.mutateAsync({ service_id: serviceId, ...changedFree });
    },
  };
}
