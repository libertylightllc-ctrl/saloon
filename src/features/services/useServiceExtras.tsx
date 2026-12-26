/**
 * What a service's form saves after the service itself, as it needs the service's id: a pet service's size prices, the
 * add-ons and the prices by person (Release 7). Only what was changed here is sent.
 */
import { useState } from 'react';

import { useWorkspace } from '@/features/auth/session';
import { useSaveAddOns, useSaveSizePrices, useSaveStaffPrices, type Service } from '@/features/catalog/api';
import type { StaffPrice } from '@/features/catalog/staffPrices';
import { useLocked } from '@/features/plan/locks';

import { draftProblem, draftsInput, draftsOf, type GroupDraft } from './addOnDrafts';
import { petPricesInput, type PetPrices } from './petPrices';

export function useServiceExtras(existing: Service | undefined) {
  const { business } = useWorkspace();
  const saveSizes = useSaveSizePrices(business.id);
  const saveAddOns = useSaveAddOns(business.id);
  const savePeople = useSaveStaffPrices(business.id);
  const [changedAddOns, setAddOns] = useState<GroupDraft[] | null>(null);
  const [changedPeople, setPeople] = useState<StaffPrice[] | null>(null);
  const peopleLocked = useLocked()('staff_prices');
  const addOns = changedAddOns ?? draftsOf(existing?.options);
  const people = changedPeople ?? existing?.staff_prices ?? [];

  return {
    addOns,
    setAddOns,
    people,
    setPeople,
    /** Every add-on can be saved. */
    ok: addOns.every((g) => draftProblem(g) === null),
    pending: saveSizes.isPending || saveAddOns.isPending || savePeople.isPending,
    error: saveSizes.error ?? saveAddOns.error ?? savePeople.error,
    /** One after the other; throws at the first that fails, and the next Save sends them again. */
    save: async (serviceId: string, prices: PetPrices | null, forPets: boolean) => {
      if (forPets && prices) await saveSizes.mutateAsync({ service_id: serviceId, ...petPricesInput(prices) });
      if (changedAddOns) await saveAddOns.mutateAsync({ service_id: serviceId, groups: draftsInput(changedAddOns) });
      if (changedPeople && !forPets && !peopleLocked) await savePeople.mutateAsync({ service_id: serviceId, rows: changedPeople });
    },
  };
}
