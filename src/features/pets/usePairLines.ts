/** Who baths and who grooms a pet, and when, as lines for the queue ("Bath: Sami · 10:05 AM to 10:41 AM"). */
import { useTranslation } from 'react-i18next';

import { useTerms } from '@/features/mode/useTerms';
import { useEmployees, type Appointment } from '@/features/queue/api';
import { useDates } from '@/lib/useDates';

import { nameOf } from './pair';

export function usePairLines(item: Appointment | null, timeZone: string): string[] | null {
  const { t } = useTranslation();
  const terms = useTerms();
  const dates = useDates();
  const people = useEmployees(item?.branch_id ?? '', Boolean(item?.bath_min)).data;
  if (!item || (item.bath_min === null && !item.bath_started_at)) return null;
  const groomer = item.employees?.full_name ?? terms.anyStaff;
  // Someone who left the salon is not on the staff list: the part is still shown, without a name.
  const bather = item.bather_id ? (nameOf(people, item.bather_id) ?? '…') : groomer;
  const at = (iso: string) => dates.at(iso, timeZone, 'HH:mm');
  const line = (part: 'bath' | 'groom', name: string, from: string | null, to: string | null) =>
    from && to
      ? t('pets.pair.partTimes', { part: t(`pets.pair.${part}`), name, from: at(from), to: at(to) })
      : from
        ? t('pets.pair.partSince', { part: t(`pets.pair.${part}`), name, from: at(from) })
        : `${t(`pets.pair.${part}`)}: ${name}`;
  return [line('bath', bather, item.bath_started_at, item.bath_ended_at), line('groom', groomer, item.groom_started_at, item.ready_at)];
}
