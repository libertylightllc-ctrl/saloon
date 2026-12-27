/**
 * "The rest of the team" on a stylist's My bookings (owner's fix list, 16 Nov): each other person's booked times for the
 * day, as busy ranges with no client names. Touching or overlapping bookings read as one range.
 */
export interface BusySlot {
  employee_id: string | null;
  scheduled_at: string;
  duration_min: number;
  /** The way to a home visit and back is busy too (Release 4). */
  travel_before_min?: number;
  travel_after_min?: number;
  /** Free inside the visit (Release 7): after so many minutes, for so many. */
  free_from_min?: number | null;
  free_min?: number | null;
}

export interface BusyRange {
  start: number;
  end: number;
}

/** A visit with free time inside is its work before and its work after. */
const parts = (slot: BusySlot): BusySlot[] => {
  if (!slot.free_from_min || !slot.free_min) return [slot];
  const again = slot.free_from_min + slot.free_min;
  return [
    { ...slot, duration_min: slot.free_from_min },
    { ...slot, scheduled_at: new Date(Date.parse(slot.scheduled_at) + again * 60_000).toISOString(), duration_min: slot.duration_min - again },
  ];
};

/** Each person's busy ranges (milliseconds), merged and in order; unassigned bookings and `me` are left out. */
export function busyByPerson(slots: BusySlot[], me: string | null): Map<string, BusyRange[]> {
  const out = new Map<string, BusyRange[]>();
  const sorted = slots.flatMap(parts).sort((a, b) => Date.parse(a.scheduled_at) - Date.parse(b.scheduled_at));
  for (const slot of sorted) {
    if (!slot.employee_id || slot.employee_id === me) continue;
    const start = Date.parse(slot.scheduled_at) - (slot.travel_before_min ?? 0) * 60_000;
    const end = Date.parse(slot.scheduled_at) + (slot.duration_min + (slot.travel_after_min ?? 0)) * 60_000;
    const ranges = out.get(slot.employee_id) ?? [];
    const last = ranges[ranges.length - 1];
    if (last && start <= last.end) [last.start, last.end] = [Math.min(last.start, start), Math.max(last.end, end)];
    else ranges.push({ start, end });
    out.set(slot.employee_id, ranges);
  }
  return out;
}
