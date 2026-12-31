/** The booking page's choices: services, who, which day, what time. */
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ServiceChoices } from '@/features/catalog/ServiceChoices';
import { priceFrom, withPerson } from '@/features/catalog/staffPrices';
import type { Place } from '@/features/home/homeBooking';
import { nightTime } from '@/features/hours/nightTime';
import { type CurrencyCode } from '@/lib/currencies';
import { shiftBusinessDate, type BusinessDate } from '@/lib/dates';
import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import { Chip, ScrollRow, SlotButtons } from '@/ui';

import type { BookingPage, BookingService } from './api';

import { SalonTime } from './SalonTime';

/** How many days ahead the page offers (the server allows 30), until the salon has rules of its own (Release 7). */
export const DAYS_AHEAD = 14;
/** The chips for "today and this many days after it"; without a rule, as many as before. */
export const dayCount = (daysAhead: number | undefined, usual: number) => (daysAhead === undefined ? usual : daysAhead + 1);

/** The services done at a place, with the price and minutes they have there; at the salon, those of the person chosen. */
export const bookable = (page: BookingPage, place: Place, person: string | null = null): BookingService[] =>
  page.services
    .filter((s) => !s.place || s.place === 'both' || s.place === place)
    .map((s) =>
      place === 'home'
        ? { ...s, price_minor: s.home_price_minor ?? s.price_minor, duration_min: s.home_duration_min ?? s.duration_min }
        : withPerson(s, person),
    );

export function ServiceList({
  page,
  currency,
  picked,
  onToggle,
  place = 'salon',
  person = null,
}: {
  page: BookingPage;
  currency: CurrencyCode;
  picked: string[];
  onToggle: (id: string) => void;
  /** Where the visit is: only what is done there, at its price there (Release 4). */
  place?: Place;
  /** Who is chosen: their own prices (Release 7). With anyone, "From" where the prices differ. */
  person?: string | null;
}) {
  return (
    <ServiceChoices
      services={bookable(page, place, person).map((s) => {
        const from = place === 'home' || person ? null : priceFrom(s);
        return { id: s.id, name: s.name, category_id: s.category_id, price: from ?? s.price_minor, from: from !== null, minutes: s.duration_min };
      })}
      categories={page.categories}
      picked={picked}
      onToggle={onToggle}
      look="rows"
      currency={currency}
      testID="booking-service"
    />
  );
}

/** Anyone, or one person by first name. */
export function StaffChips({ page, value, onChange }: { page: BookingPage; value: string | null; onChange: (id: string | null) => void }) {
  const { t } = useTranslation();
  return (
    <View style={styles.chips} accessibilityRole="radiogroup">
      <Chip label={t('booking.anyone')} selected={value === null} onPress={() => onChange(null)} testID="booking-staff-any" />
      {page.staff.map((s) => (
        <Chip key={s.id} label={s.name} selected={value === s.id} onPress={() => onChange(s.id)} testID={`booking-staff-${s.name}`} />
      ))}
    </View>
  );
}

/** The next days, today first; days the salon is closed cannot be picked. */
export function DayChips({
  page,
  value,
  onChange,
  ahead,
}: {
  page: { salon: { today: BusinessDate; open_days: number[]; open_dates?: BusinessDate[]; days_ahead?: number } };
  /** How many days to offer, today first (Change Time: up to 30 days ahead). */
  ahead?: number;
  value: BusinessDate | null;
  onChange: (d: BusinessDate) => void;
}) {
  const { t } = useTranslation();
  const dates = useDates();
  const days = Array.from({ length: ahead ?? dayCount(page.salon.days_ahead, DAYS_AHEAD) }, (_, i) => shiftBusinessDate(page.salon.today, i));
  // Special Hours can close a day or open one that is normally closed; the database lists the days that take bookings.
  const listed = page.salon.open_dates;
  const open = (d: BusinessDate) => (listed ? listed.includes(d) : page.salon.open_days.includes(new Date(`${d}T12:00:00Z`).getUTCDay()));
  return (
    <ScrollRow beside contentContainerStyle={styles.days} chosen={value ? days.filter(open).indexOf(value) : undefined}>
      {days.map((d, i) =>
        open(d) ? (
          <Chip
            key={d}
            label={i === 0 ? t('booking.today') : i === 1 ? t('booking.tomorrow') : dates.day(d, 'EEE d MMM')}
            selected={value === d}
            onPress={() => onChange(d)}
            testID={`booking-day-${d}`}
          />
        ) : null,
      )}
    </ScrollRow>
  );
}

/** The free start times, in the salon's time zone and the person's own clock (12 or 24 hours). */
export function TimeGrid({
  slots,
  day,
  timeZone,
  value,
  onChange,
}: {
  slots: { slot: string; starts_at: string }[];
  /** The day picked: a time after its midnight names its real day. */
  day: BusinessDate;
  timeZone: string;
  value: string | null;
  onChange: (startsAt: string) => void;
}) {
  const dates = useDates();
  // The same even grid as the staff Move sheet (the owner, 16 Dec 2026: no rows of two next to rows of three).
  return (
    <>
      <SalonTime timeZone={timeZone} at={slots[0]?.starts_at} />
      <SlotButtons
        items={slots.map((s) => ({
          key: s.starts_at,
          label: dates.at(s.starts_at, timeZone, 'HH:mm'),
          day: nightTime(s.starts_at, day, timeZone) ? dates.at(s.starts_at, timeZone, 'EEE') : undefined,
          available: true,
          selected: value === s.starts_at,
          onPress: () => onChange(s.starts_at),
          testID: `booking-time-${s.slot}`,
        }))}
      />
    </>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  days: { gap: spacing.sm, paddingVertical: 2 },
});
