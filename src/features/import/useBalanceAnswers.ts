/** What the owner answers for a file of opening balances (Release 5B): about the whole file, missing costs, and what a visit is worth. */
import { useMemo, useState } from 'react';

import { isBalance } from './balanceColumns';
import { aboutOpen, aboutQuestions, missingCosts, optionsToSend, visitValues, type BalanceOptions } from './balanceRows';
import type { ImportLists, Setup } from './plan';
import type { Table } from './readFile';

export function useBalanceAnswers(table: Table | null, setup: Setup | null, lists: ImportLists, decimals: number) {
  const [options, setOptions] = useState<BalanceOptions>({});
  const [costs, setCosts] = useState<Record<string, number>>({});
  const [visits, setVisits] = useState<Record<string, number | null>>({});
  const kind = setup?.kind;
  const how = (s: Setup) => ({ country: lists.country_code, order: s.order, decimals });
  /** A new object on every render, the same words in it: compared by them. */
  const same = JSON.stringify(setup);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const noCosts = useMemo(() => (table && setup ? missingCosts(table, setup, lists, how(setup)) : []), [table, same, lists, decimals]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const worth = useMemo(() => (table && setup ? visitValues(table, setup, lists, how(setup)) : []), [table, same, lists, decimals]);
  const asked = isBalance(kind) ? aboutQuestions(kind, setup!.fields, lists) : [];
  return {
    options, costs, visits, noCosts, worth, asked,
    /** Costs still missing, and visit values emptied and not filled in again. */
    valuesOpen: noCosts.filter((c) => costs[c.key] === undefined).length + worth.filter((w) => visits[w.key] === null).length,
    aboutOpen: isBalance(kind) ? aboutOpen(kind, asked, options) : 0,
    /** Another answer about the tax takes the accountant's tick off. */
    setOption: (change: BalanceOptions) => setOptions((all) => ({ ...all, ...('tax_charged' in change ? { tax_checked: false } : {}), ...change })),
    setCost: (key: string, cost: number | null) => setCosts(({ [key]: _old, ...rest }) => (cost === null ? rest : { ...rest, [key]: cost })),
    /** 0 for every product that has no cost yet. */
    noCost: () => setCosts((all) => ({ ...Object.fromEntries(noCosts.map((c) => [c.key, 0])), ...all })),
    setVisit: (key: string, value: number | null) => setVisits((all) => ({ ...all, [key]: value })),
    /** The answers as they go with the rows. The suggested values too, so that a later price change moves nothing. */
    within: (s: Setup): Setup => (isBalance(s.kind)
      ? { ...s, options: optionsToSend(s.kind, s.fields, lists, options), costs, visits: Object.fromEntries(worth.map((w) => [w.key, visits[w.key] ?? w.suggested])) }
      : s),
    /** Something of this file has to be typed or looked at first. */
    more: (s: Setup) => Boolean(table && (missingCosts(table, s, lists, how(s)).length || visitValues(table, s, lists, how(s)).length)),
    clear: () => {
      setOptions({});
      setCosts({});
      setVisits({});
    },
  };
}
