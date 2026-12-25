/** The bather and the groomer at checkout, all in one: whose part, who has the tip, and what create_sale is sent. */
import { useState, type ReactNode } from 'react';

import { useWorkspace } from '@/features/auth/session';
import type { Service } from '@/features/catalog/api';
import { nameOf } from '@/features/pets/pair';
import type { Employee } from '@/features/queue/api';
import type { SaleInput } from '@/features/sales/api';
import type { Minor } from '@/lib/money';

import type { BasketLine } from './basket';
import { PairAtCheckout } from './PairAtCheckout';
import { groomerAsked, isPair, pairGroups, tipChoice, tipInput, tipPairs, tipPartOk, type TipChoice } from './pairLines';
import { TipFor } from './TipFor';

export interface PairCheckout {
  /** Under the staff: who bathed and who groomed each pet. */
  who: ReactNode;
  /** Under the tip: who it is for. */
  tip: ReactNode;
  payload: Pick<SaleInput, 'tip_employee_id' | 'tip_bather_id' | 'tip_bather_minor'>;
  /** Who groomed is still to be said. */
  asks: boolean;
  /** … and the sale's own row of people answers it, not a pet's card. */
  asksForSale: boolean;
  /** The bather's part of the tip is more than the tip. */
  wrong: boolean;
  /** Whose commission the sale records, when two people share a service. */
  names: string | null;
  reset: () => void;
}

export function usePairCheckout(p: {
  lines: BasketLine[];
  onLines: (update: (lines: BasketLine[]) => BasketLine[]) => void;
  services: readonly Service[];
  people: readonly Employee[];
  employeeId: string | null;
  together: boolean;
  atHome: boolean;
  tip: Minor;
}): PairCheckout {
  const { role, employeeId: me } = useWorkspace();
  const [chosen, setChosen] = useState<TipChoice | null>(null);
  const staff = role === 'staff';
  const groups = p.atHome ? [] : pairGroups(p.lines, { services: p.services, employeeId: p.employeeId, together: p.together, staff });
  const pairs = tipPairs(groups);
  const choice = tipChoice(chosen, pairs, staff ? me : null);
  const name = (id: string) => nameOf(p.people, id) ?? '…';
  return {
    who: groups.length ? <PairAtCheckout groups={groups} people={p.people} staff={staff} canShare={role === 'owner' || role === 'manager'} onLines={p.onLines} /> : null,
    tip: choice && p.tip > 0 ? <TipFor tip={p.tip} pairs={pairs} choice={choice} nameOf={name} onChange={setChosen} /> : null,
    payload: tipInput(choice, p.tip),
    asks: groomerAsked(groups),
    asksForSale: groomerAsked(groups.filter((g) => !g.asks)),
    wrong: p.tip > 0 && !tipPartOk(choice, p.tip),
    names: groups.some(isPair) ? [...new Set(pairs.flatMap((x) => [x.batherId, x.groomerId]))].map(name).join(' & ') : null,
    reset: () => setChosen(null),
  };
}
