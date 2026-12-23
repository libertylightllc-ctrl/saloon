/** The start times offered to staff. One after midnight, on a night that runs late, names its real day ("Sat 1:00 AM"). */
import { useWorkspace } from '@/features/auth/session';
import { nightTime } from '@/features/hours/nightTime';
import type { BusinessDate } from '@/lib/dates';
import { useDates } from '@/lib/useDates';
import { SlotButtons } from '@/ui';

export interface StaffSlot {
  slot: string;
  starts_at: string;
  available: boolean;
}

/** The slot that starts at a moment; two on a long night can share a clock time, so the moment is what is chosen. */
export const slotAt = <S extends { starts_at: string }>(slots: readonly S[] | undefined, at: string | undefined): S | undefined =>
  at ? slots?.find((s) => new Date(s.starts_at).getTime() === new Date(at).getTime()) : undefined;

export function StaffSlots({ slots, date, value, onChange }: { slots: readonly StaffSlot[]; date: BusinessDate; value: string | undefined; onChange: (at: string) => void }) {
  const dates = useDates();
  const { business } = useWorkspace();
  const chosen = slotAt(slots, value);
  return (
    <SlotButtons
      items={slots.map((s) => {
        const late = nightTime(s.starts_at, date, business.timezone);
        return {
          key: s.starts_at,
          label: dates.at(s.starts_at, business.timezone, 'HH:mm'),
          day: late ? dates.at(s.starts_at, business.timezone, 'EEE') : undefined,
          available: s.available,
          selected: s === chosen,
          onPress: () => onChange(s.starts_at),
          testID: `slot-${late ? 'next-' : ''}${s.slot}`,
        };
      })}
    />
  );
}
