import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';

import { useWorkspace } from '@/features/auth/session';
import { formatBps, formatMoney } from '@/lib/money';
import { useDates } from '@/lib/useDates';
import type { IconName } from '@/ui';

import type { AppNotification } from './api';
import {
  digestParts as digestWords,
  notificationWords,
  type Formats,
  type NotificationType,
  type Words,
} from './words';

export type { Formats } from './words';

/** The icon of each alert type with words of its own (./words.ts). */
export const NOTIFICATION_ICON = {
  new_booking: 'calendarPlus',
  online_booking: 'calendarPlus',
  online_cancelled: 'calendarX',
  booking_request: 'calendarClock',
  request_ended: 'hourglass',
  waitlist_free: 'bell',
  booking_moved: 'calendarClock',
  online_moved: 'calendarClock',
  booking_cancelled: 'calendarX',
  advance_returned: 'rotate',
  client_arrived: 'userCheck',
  no_show: 'calendarX',
  long_wait: 'hourglass',
  close_submitted: 'banknote',
  cash_difference: 'warning',
  missed_clock_out: 'clock',
  staff_not_in: 'clock',
  staff_clocked_in: 'userCheck',
  staff_clocked_out: 'logOut',
  staff_new_device: 'smartphone',
  low_stock: 'package',
  delivery_waiting: 'truck',
  bill_due: 'receipt',
  month_ready: 'lock',
  document_due: 'shield',
  payroll_generated: 'wallet',
  refund_requested: 'rotate',
  refund_made: 'rotate',
  discount_over_limit: 'percent',
  daily_digest: 'sparkles',
  support_reply: 'messageCircle',
  support_waiting: 'messageCircle',
  support_solved: 'thumbsUp',
  trial_ending: 'sparkles',
  plan_ending: 'wallet',
  plan_activated: 'wallet',
  plan_offer: 'sparkles',
  plan_declined: 'messageCircle',
  leave_requested: 'calendar',
  leave_approved: 'circleCheck',
  leave_declined: 'calendarX',
  leave_added: 'calendarPlus',
  leave_cancelled: 'calendarX',
  vaccinations_due: 'syringe',
  pets_due: 'bell',
  import_done: 'circleCheck',
  import_returned: 'messageCircle',
  import_expired: 'archive',
  push_test: 'bell',
} as const satisfies Record<NotificationType, IconName>;
/** The morning summary's extra parts (./words.ts). */
export const digestParts = (d: Record<string, unknown>, t: TFunction): string[] =>
  digestWords(d, t as unknown as Words);

/** The words for a notification in the app language (the push to the phone uses the same words, ./words.ts). */
export function notificationText(
  n: Pick<AppNotification, 'type' | 'title' | 'body' | 'data'>,
  t: TFunction,
  f: Formats,
) {
  return notificationWords(n, t as unknown as Words, f, {
    amount: (minor) => formatMoney(minor),
    bps: (bps) => formatBps(bps),
  });
}

export function useNotificationText() {
  const { t } = useTranslation();
  const dates = useDates();
  const { business } = useWorkspace();
  const f: Formats = {
    at: (iso) => dates.at(iso, business.timezone, 'EEE d MMM · HH:mm'),
    day: dates.day,
    time: (iso, zone) => dates.at(iso, zone, 'HH:mm'),
  };
  return (n: AppNotification) => notificationText(n, t, f);
}
