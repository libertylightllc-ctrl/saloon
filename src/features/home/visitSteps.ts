/** What comes next at a home visit: On My Way, then Arrived, then Done, then the payment. Pure; tested. */
import type { VisitStep } from './api';

export interface StepsOf {
  status: string;
  on_my_way_at: string | null;
  done_at: string | null;
}

export function nextStep(visit: StepsOf): VisitStep | null {
  if (visit.status === 'booked' || visit.status === 'waiting')
    return visit.on_my_way_at ? 'arrived' : 'on_my_way';
  if (visit.status === 'in_progress') return visit.done_at ? null : 'done';
  return null;
}
