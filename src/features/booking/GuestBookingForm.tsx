/**
 * A Group on the booking page (Release 7 A-2): up to four guests, each with a first name, services and a person, at the
 * same time or one after the other. One person books and gets one link. At the salon only.
 */
import { zodResolver } from '@hookform/resolvers/zod';
import { useState, type ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AddOnPicker } from '@/features/catalog/AddOnPicker';
import { hasAddOns, unanswered } from '@/features/catalog/addOns';
import { priceFrom } from '@/features/catalog/staffPrices';
import { GuestCard } from '@/features/groups/GuestCard';
import { groupMinutes, guestInput, guestsReady, guestVisit, newGuest, ONLINE_MOST, samePerson, type GuestDraft, type GuestHow } from '@/features/groups/guests';
import { isCurrency } from '@/lib/currencies';
import type { BusinessDate } from '@/lib/dates';
import { formatMoney, sum } from '@/lib/money';
import { phoneToSave } from '@/lib/phone';
import { openMyBooking } from '@/lib/privatePages';
import { spacing } from '@/theme';
import { Button, SectionHeader, SegmentTabs, Text } from '@/ui';

import type { BookingPage } from './api';
import { BookingError } from './BookingError';
import { BookingFooter } from './BookingFooter';
import { BookingLayout } from './BookingLayout';
import { DetailsFields, PoweredBy, schemaFor, type Details } from './BookingParts';
import { bookable, DayChips, ServiceList, StaffChips } from './BookingPickers';
import { useBookGuests, useOnlineGuestTimes } from './guestApi';
import { HoursNotices } from './HoursNotices';
import { PolicyTick } from './PolicyTick';
import { usePolicy } from './policy';
import { SalonCard } from './SalonCard';
import { TimeStep } from './TimeStep';
import { useWaitlist } from './waitlistApi';

/** `choice`: Just Me or A Group, above everything. */
export function GuestBookingForm({ slug, page, choice }: { slug: string; page: BookingPage; choice: ReactNode }) {
  const { t, i18n } = useTranslation();
  const currency = isCurrency(page.salon.currency) ? page.salon.currency : 'USD';
  const [guests, setGuests] = useState<GuestDraft[]>([newGuest('1'), newGuest('2')]);
  const [made, setMade] = useState(3);
  const [how, setHow] = useState<GuestHow>('together');
  const [day, setDay] = useState<BusinessDate | null>(null);
  const [time, setTime] = useState<string | null>(null);

  const visits = guests.map((guest) => ({ guest, ...guestVisit(guest, bookable(page, 'salon', guest.employeeId)) }));
  const ask = visits.map((v) => unanswered(v.its, v.guest.addOnIds)).find((g) => g !== null) ?? null;
  const same = samePerson(guests, how);
  const ready = guestsReady(guests) && !same;
  const input = { how, guests: visits.map((v) => guestInput(v.guest, v.addOns)) };
  const slots = useOnlineGuestTimes(slug, ready && !ask ? day : null, input);
  // The waitlist is for one visit; a group that does not fit picks another day.
  const waitlist = useWaitlist(slug, false, day);
  const book = useBookGuests(slug);
  const policy = usePolicy(page.salon.policy);
  const form = useForm<Details>({ resolver: zodResolver(schemaFor(page.salon.country_code)), defaultValues: { name: '', phone: '', notes: '' } });

  const from = visits.some((v) => v.guest.employeeId === null && v.its.some((s) => priceFrom(s) !== null));
  const total = sum(visits.map((v) => v.price - (v.guest.employeeId ? 0 : sum(v.its.map((s) => s.price_minor - (priceFrom(s) ?? s.price_minor))))));
  const minutes = groupMinutes(visits.map((v) => v.minutes), how);
  const change = (key: string, patch: Partial<GuestDraft>) => {
    // A name changes nothing about the time.
    if (Object.keys(patch).some((k) => k !== 'name')) setTime(null);
    setGuests((all) => all.map((g) => (g.key === key ? { ...g, ...patch } : g)));
  };
  const toggle = (g: GuestDraft, id: string) => change(g.key, { serviceIds: g.serviceIds.includes(id) ? g.serviceIds.filter((x) => x !== id) : [...g.serviceIds, id] });
  const submit = form.handleSubmit((v) => {
    if (!time || !ready || !policy.ready) return;
    book.mutate(
      { ...input, starts_at: time, name: v.name, phone: phoneToSave(v.phone, page.salon.country_code) ?? v.phone, notes: v.notes, language: i18n.language, ...policy.input },
      { onSuccess: (r) => openMyBooking(r.token) },
    );
  });

  return (
    <BookingLayout
      salon={page.salon}
      footer={
        <BookingFooter
          error={<BookingError error={book.error} currency={currency} salon={page.salon} />}
          salon={page.salon}
          summary={
            visits.some((v) => v.its.length)
              ? [t('groups.count', { count: guests.length }), t('booking.minutes', { count: minutes }), from ? t('addOns.from', { amount: formatMoney(total, currency) }) : formatMoney(total, currency)]
              : null
          }
          onPress={submit}
          ready={Boolean(time) && ready}
          loading={book.isPending || book.isSuccess}
          waitlist={waitlist}
          policy={policy}
        />
      }
      what={
        <>
          <SalonCard salon={page.salon} named={false} />
          <HoursNotices notices={page.salon.notices} today={page.salon.today} />
          <View style={styles.section}>
            {choice}
            <Text color="textSecondary">{t('groups.intro', { count: ONLINE_MOST })}</Text>
            {page.salon.tax_added ? (
              <Text variant="small" color="textSecondary">
                {t('booking.taxAdded', { tax: page.salon.tax_name })}
              </Text>
            ) : null}
          </View>

          {visits.map(({ guest: g, its }, i) => (
            <GuestCard
              key={g.key}
              n={i + 1}
              name={g.name}
              onName={(name) => change(g.key, { name })}
              onRemove={
                guests.length > 2
                  ? () => {
                      setTime(null);
                      setGuests(guests.filter((x) => x.key !== g.key));
                    }
                  : undefined
              }
            >
              <ServiceList page={page} currency={currency} picked={g.serviceIds} onToggle={(id) => toggle(g, id)} person={g.employeeId} />
              {hasAddOns(its) ? <AddOnPicker services={its} picked={g.addOnIds} onChange={(addOnIds) => change(g.key, { addOnIds })} currency={currency} ask testID={`guest-${i + 1}-add-on`} /> : null}
              {page.staff.length ? (
                <View style={styles.section}>
                  <Text variant="bodyStrong">{t('booking.steps.staff')}</Text>
                  <StaffChips page={page} value={g.employeeId} onChange={(employeeId) => change(g.key, { employeeId })} />
                </View>
              ) : null}
            </GuestCard>
          ))}
          {guests.length < ONLINE_MOST ? (
            <Button
              label={t('groups.add')}
              icon="userPlus"
              variant="outline"
              onPress={() => {
                setTime(null);
                setGuests([...guests, newGuest(String(made))]);
                setMade(made + 1);
              }}
              testID="group-add-guest"
            />
          ) : null}
        </>
      }
      when={
        <>
          <View style={styles.section}>
            <SectionHeader title={t('groups.how')} />
            <SegmentTabs<GuestHow>
              items={[{ key: 'together', label: t('groups.together') }, { key: 'after', label: t('groups.after') }]}
              value={how}
              onChange={(h) => {
                setTime(null);
                setHow(h);
              }}
              testID="group-how"
            />
          </View>

          <View style={styles.section}>
            <SectionHeader title={t('booking.steps.day')} />
            <DayChips
              page={page}
              value={day}
              onChange={(d) => {
                setTime(null);
                setDay(d);
              }}
            />
          </View>

          <TimeStep
            first={same ? t('groups.same') : !guestsReady(guests) ? t('groups.pickFirst') : !day ? t('booking.pickFirst') : null}
            ask={ask}
            addressFirst={false}
            slots={slots}
            day={day}
            timeZone={page.salon.timezone}
            value={time}
            onChange={setTime}
            waitlist={waitlist}
            noTimes={t('groups.noTimes')}
          />

          <DetailsFields control={form.control} country={page.salon.country_code} />
          <PolicyTick part={policy} />
        </>
      }
      end={<PoweredBy slug={slug} />}
    />
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.md },
});
