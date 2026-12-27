/** The repeat a new booking may have: how often, how many visits, and an answer for each date that does not fit. */
import { useState } from 'react';

import { useRepeatDates, useSaveRepeat, type RepeatOf } from './api';
import { visitsOf, type Answers, type DateAnswer } from './dates';

export function useRepeat(branchId: string, booking: RepeatOf | null, scheduledAt: string | null) {
  const [on, setOn] = useState(false);
  const [every, setEvery] = useState(4);
  const [visits, setVisits] = useState(6);
  const [answered, setAnswered] = useState<{ to: string; answers: Answers }>({ to: '', answers: {} });
  const active = on && booking !== null;
  const ask = active && scheduledAt ? { booking, scheduled_at: scheduledAt, every_weeks: every, visits } : null;
  const dates = useRepeatDates(branchId, ask);
  const save = useSaveRepeat(branchId);
  // Another service, person, time or rhythm asks again.
  const question = JSON.stringify(ask);
  const answers = answered.to === question ? answered.answers : {};
  const chosen = ask ? visitsOf(dates.data, answers) : null;
  return {
    /** Offered for this kind of booking; what it is made of may still be missing. */
    on, setOn, every, setEvery, visits, setVisits, dates, answers, chosen, save,
    active,
    timeChosen: ask !== null,
    answer: (at: string, answer: DateAnswer | null) => {
      const next = { ...answers };
      if (answer) next[at] = answer;
      else delete next[at];
      setAnswered({ to: question, answers: next });
    },
    /** Every date is settled, and there are at least two visits. */
    ready: chosen !== null && chosen.length > 1,
  };
}
export type Repeat = ReturnType<typeof useRepeat>;
