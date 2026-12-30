/**
 * saloqo.com/b/<link>: a salon's booking page (owner, 2026-10-20). Anyone can open it — no account, no download: pick
 * services, who (or anyone), a day and a free time, then a name and phone number. In the look of the salon's type (rose for a
 * ladies' salon; owner, 30 Dec 2026) and the visitor's language. The booking lands in the salon's queue at once.
 */
import { zodResolver } from '@hookform/resolvers/zod';
import { Redirect } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AddOnPicker } from '@/features/catalog/AddOnPicker';
import { addOnsMinutes, addOnsPrice, chosenAddOns, chosenIds, hasAddOns, unanswered } from '@/features/catalog/addOns';
import { priceFrom } from '@/features/catalog/staffPrices';
import type { Place } from '@/features/home/homeBooking';
import { useHideBootShell } from '@/lib/bootShell';
import { usePageMeta } from '@/lib/pageMeta';
import { isCurrency } from '@/lib/currencies';
import type { BusinessDate } from '@/lib/dates';
import { formatMoney, sum } from '@/lib/money';
import { phoneToSave } from '@/lib/phone';
import { openMyBooking } from '@/lib/privatePages';
import { useDates } from '@/lib/useDates';
import { spacing, ThemeProvider } from '@/theme';
import { EmptyState, HeaderBand, QueryState, Screen, SectionHeader, SegmentTabs, Text } from '@/ui';

import { useBook, useBookingLinkStatus, useBookingPage, useBookingSlots, type BookingPage } from './api';
import { BookHome, PlacePicker } from './BookHome';
import { DetailsFields, PoweredBy, schemaFor, type Details } from './BookingParts';
import { bookable, DayChips, ServiceList, StaffChips } from './BookingPickers';
import { BookingError } from './BookingError';
import { BookingFooter } from './BookingFooter';
import { BOOKING_WIDTH, BookingLayout } from './BookingLayout';
import { GoodToKnow } from './GoodToKnow';
import { GuestBookingForm } from './GuestBookingForm';
import { HoursNotices } from './HoursNotices';
import { ChosenServices } from './ChosenServices';
import { choiceFrom, type LinkChoice } from './linkChoice';
import { bookingMeta } from './meta';
import { PetBookingForm } from './PetBookingForm';
import { PolicyTick } from './PolicyTick';
import { usePolicy } from './policy';
import { SalonCard } from './SalonCard';
import { TimeStep } from './TimeStep';
import { useHomePart } from './useHomePart';
import { useWaitlist } from './waitlistApi';

/** `asked`: services and a person the salon chose for the customer (Send Booking Link, Release 7). */
export function BookingScreen({ slug, link: from = null, asked = {} }: { slug: string; link?: string | null; asked?: { s?: string; w?: string } }) {
  const { t } = useTranslation();
  const page = useBookingPage(slug);
  // The instant first screen (the band with the salon's name) goes once this screen has drawn its own.
  useHideBootShell(!page.isLoading);
  // An old link goes on to the salon's current one (owner's fix list D3; the website already redirects it). "Not
  // available" only for a salon's link whose page is off; a link no salon ever had says so.
  const link = useBookingLinkStatus(slug, page.data === null);
  if (link.data?.status === 'moved') return <Redirect href={`/b/${link.data.link}`} />;
  return (
    <QueryState query={page}>
      {(p) =>
        p ? (
          <ThemeProvider mode={p.salon.mode}>
            {p.pets ? <PetBookingForm slug={slug} page={p} info={p.pets} link={from} asked={choiceFrom(asked, p)} /> : <SalonForm slug={slug} page={p} asked={choiceFrom(asked, p)} />}
          </ThemeProvider>
        ) : link.isPending ? null : (
          <Screen centre={BOOKING_WIDTH} header={<HeaderBand title={t('booking.title')} />}>
            <EmptyState
              illustration="no-results"
              message={t(link.data?.status === 'unknown' ? 'booking.noSuchLink' : 'booking.notFound')}
            />
          </Screen>
        )
      }
    </QueryState>
  );
}

/** One visit, or a group where the salon takes groups online (Release 7). */
function SalonForm({ slug, page, asked }: { slug: string; page: BookingPage; asked: LinkChoice }) {
  const { t } = useTranslation();
  // "Book at Al Barsha Gents, Dubai – Saloqo", "Book Beard trim, Haircut … at Al Barsha Gents online." (as the link preview).
  const meta = bookingMeta(page.salon, page.services, t as (key: string, values?: Record<string, unknown>) => string);
  usePageMeta(meta.title, meta.description);
  const [who, setWho] = useState<'me' | 'group'>('me');
  if (!page.salon.groups) return <BookingForm slug={slug} page={page} asked={asked} />;
  const choice = (
    <SegmentTabs<'me' | 'group'>
      items={[{ key: 'me', label: t('groups.justMe') }, { key: 'group', label: t('groups.aGroup') }]}
      value={who}
      onChange={setWho}
      testID="booking-who"
    />
  );
  return who === 'group' ? <GuestBookingForm slug={slug} page={page} choice={choice} /> : <BookingForm slug={slug} page={page} asked={asked} choice={choice} />;
}

function BookingForm({ slug, page, asked, choice = null }: { slug: string; page: BookingPage; asked: LinkChoice; choice?: ReactNode }) {
  const { t, i18n } = useTranslation();
  const dates = useDates();
  const currency = isCurrency(page.salon.currency) ? page.salon.currency : 'USD';
  const [services, setServices] = useState<string[]>(asked.services);
  // The salon chose for them (Send Booking Link): only that, with Change.
  const [folded, setFolded] = useState(asked.services.length > 0);
  const [addOns, setAddOns] = useState<string[]>([]);
  const [staff, setStaff] = useState<string | null>(asked.staff);
  const [day, setDay] = useState<BusinessDate | null>(null);
  const [time, setTime] = useState<string | null>(null);
  const home = useHomePart(slug, page, services);
  const person = home.atHome ? null : staff;
  const chosen = bookable(page, home.place, person).filter((s) => services.includes(s.id));
  // The add-ons of what is still chosen, and the group that must be answered before the visit's length is known.
  const optionIds = chosenIds(chosen, addOns);
  const ask = unanswered(chosen, addOns);
  const slots = useBookingSlots(slug, ask ? null : day, services, staff, home.atHome, optionIds);
  const book = useBook(slug);
  const policy = usePolicy(page.salon.policy);
  const form = useForm<Details>({
    resolver: zodResolver(schemaFor(page.salon.country_code)),
    defaultValues: { name: '', phone: '', notes: '' },
  });
  const extras = chosenAddOns(chosen, addOns);
  const from = !home.atHome && staff === null && chosen.some((s) => priceFrom(s) !== null);
  const total = sum(chosen.map((s) => (from ? priceFrom(s) : null) ?? s.price_minor)) + addOnsPrice(extras) + home.fee;
  const minutes = sum(chosen.map((s) => s.duration_min ?? 0)) + addOnsMinutes(extras);
  // A different service, person or day: the time picked before may no longer be free.
  const toggle = (id: string) => {
    setTime(null);
    setServices((now) => (now.includes(id) ? now.filter((x) => x !== id) : [...now, id]));
  };
  const pickStaff = (id: string | null) => {
    setTime(null);
    setStaff(id);
  };
  const pickDay = (d: BusinessDate) => {
    setTime(null);
    setDay(d);
  };

  const pickPlace = (place: Place) => {
    setTime(null);
    home.setPlace(place);
    // What isn't done there comes off.
    const there = bookable(page, place).map((s) => s.id);
    setServices((now) => now.filter((id) => there.includes(id)));
  };
  // At home the address and its travel fee come before the times.
  const waits = home.stop;
  const full = Boolean(page.salon.waitlist) && !home.atHome && !ask && services.length > 0 && slots.data?.length === 0;
  const waitlist = useWaitlist(slug, full, day);
  const pickAddOns = (ids: string[]) => {
    setTime(null);
    setAddOns(ids);
  };

  const optionInput = optionIds.length ? { option_ids: optionIds } : {};
  const submit = form.handleSubmit((v) => {
    const phone = phoneToSave(v.phone, page.salon.country_code) ?? v.phone;
    if (waitlist.offered && day) {
      waitlist.join.mutate({ service_ids: services, ...optionInput, employee_id: staff, day, name: v.name, phone, language: i18n.language });
      return;
    }
    if (!time || waits || !policy.ready) return;
    book.mutate(
      {
        service_ids: services,
        ...optionInput,
        employee_id: staff,
        starts_at: time,
        name: v.name,
        phone,
        notes: v.notes,
        // Release 1: reminders go out in the language the customer booked in.
        language: i18n.language,
        ...home.input,
        ...policy.input,
      },
      { onSuccess: (r) => openMyBooking(r.token) },
    );
  });

  return (
    <BookingLayout
      salon={page.salon}
      footer={
        <BookingFooter
          error={<BookingError error={waitlist.join.error ?? book.error} currency={currency} salon={page.salon} />}
          salon={page.salon}
          when={time && day ? [dates.at(time, page.salon.timezone, 'EEE d MMM, HH:mm'), page.staff.find((s) => s.id === person)?.name].filter(Boolean).join(' · ') : null}
          summary={
            chosen.length
              ? [t('booking.servicesCount', { count: chosen.length }), minutes ? t('booking.minutes', { count: minutes }) : null, from ? t('addOns.from', { amount: formatMoney(total, currency) }) : formatMoney(total, currency)]
              : null
          }
          onPress={submit}
          ready={Boolean(time) && waits === null}
          loading={book.isPending || book.isSuccess}
          waitlist={waitlist}
          policy={policy}
        />
      }
      what={
        <>
          <SalonCard salon={page.salon} named={false} />
          <HoursNotices notices={page.salon.notices} today={page.salon.today} />

          {choice}
          <PlacePicker part={home} onChange={pickPlace} />

          <View style={styles.section}>
            <SectionHeader title={t('booking.steps.services')} />
            {page.salon.tax_added ? (
              <Text variant="small" color="textSecondary">
                {t('booking.taxAdded', { tax: page.salon.tax_name })}
              </Text>
            ) : null}
            {folded && chosen.length ? (
              <ChosenServices services={chosen.map((s) => ({ id: s.id, name: s.name, price: (from ? priceFrom(s) : null) ?? s.price_minor, from: from && priceFrom(s) !== null, minutes: s.duration_min }))} currency={currency} onChange={() => setFolded(false)} />
            ) : (
              <ServiceList page={page} currency={currency} picked={services} onToggle={toggle} place={home.place} person={person} />
            )}
          </View>

          {hasAddOns(chosen) ? (
            <View style={styles.section}>
              <SectionHeader title={t('addOns.title')} />
              <AddOnPicker services={chosen} picked={addOns} onChange={pickAddOns} currency={currency} ask testID="booking-add-on" />
            </View>
          ) : null}

          {home.atHome ? (
            <View style={styles.section}>
              <SectionHeader title={t('homeVisits.online.where')} />
              <BookHome page={page} part={home} services={chosen.map((s) => s.name)} currency={currency} />
            </View>
          ) : null}
        </>
      }
      when={
        <>
          {page.staff.length ? (
            <View style={styles.section}>
              <SectionHeader title={t('booking.steps.staff')} />
              <StaffChips page={page} value={staff} onChange={pickStaff} />
            </View>
          ) : null}

          <View style={styles.section}>
            <SectionHeader title={t('booking.steps.day')} />
            <DayChips page={page} value={day} onChange={pickDay} />
          </View>

          <TimeStep
            first={!services.length || !day ? t('booking.pickFirst') : null}
            ask={ask}
            addressFirst={waits !== null}
            slots={slots}
            day={day}
            timeZone={page.salon.timezone}
            value={time}
            onChange={setTime}
            waitlist={waitlist}
          />

          <DetailsFields control={form.control} country={page.salon.country_code} />
          {waitlist.offered ? null : <PolicyTick part={policy} />}
          {home.atHome || waitlist.offered ? null : <GoodToKnow hours={page.salon.cancel_cutoff_hours} startsAt={time} />}
        </>
      }
      end={<PoweredBy slug={slug} />}
    />
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.md },
});
