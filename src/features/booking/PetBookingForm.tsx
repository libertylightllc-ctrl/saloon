/**
 * A pet salon's booking page (Release 6): one or more pets, each with its size and services, then who, a day and a time
 * all of them fit in. Someone who comes through their own private link picks the pets the salon knows; a phone number
 * alone never shows anybody's pets.
 */
import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { addOnsMinutes, addOnsPrice, chosenAddOns, unanswered } from '@/features/catalog/addOns';
import type { Place } from '@/features/home/homeBooking';
import { isCurrency } from '@/lib/currencies';
import type { BusinessDate } from '@/lib/dates';
import { formatMoney, sum } from '@/lib/money';
import { usePageMeta } from '@/lib/pageMeta';
import { phoneToSave } from '@/lib/phone';
import { openMyBooking } from '@/lib/privatePages';
import { spacing } from '@/theme';
import { Card, SectionHeader, SegmentTabs, Text } from '@/ui';

import type { BookingPage } from './api';
import { BookHome, PlacePicker } from './BookHome';
import { DetailsFields, PoweredBy, schemaFor, type Details } from './BookingParts';
import { BookingError } from './BookingError';
import { BookingFooter } from './BookingFooter';
import { BookingLayout } from './BookingLayout';
import { bookable, DayChips, StaffChips } from './BookingPickers';
import { HoursNotices } from './HoursNotices';
import type { LinkChoice } from './linkChoice';
import { bookingMeta } from './meta';
import { OnlinePets } from './OnlinePets';
import { withServices, namesReady, newPet, onlinePrice, timesReady, useBookPets, useKnownPets, usePetSlots, visit, type OnlinePet, type PetPageInfo } from './petApi';
import { PolicyTick } from './PolicyTick';
import { usePolicy } from './policy';
import { SalonCard } from './SalonCard';
import { TimeStep } from './TimeStep';
import { useHomePart } from './useHomePart';
import { useWaitlist } from './waitlistApi';

export function PetBookingForm({ slug, page, info, link, asked }: { slug: string; page: BookingPage; info: PetPageInfo; link: string | null; asked: LinkChoice }) {
  const { t, i18n } = useTranslation();
  const meta = bookingMeta(page.salon, page.services, t as (key: string, values?: Record<string, unknown>) => string);
  usePageMeta(meta.title, meta.description);
  const currency = isCurrency(page.salon.currency) ? page.salon.currency : 'USD';
  const known = useKnownPets(link).data ?? [];
  const [typed, setTyped] = useState<OnlinePet[] | null>(null);
  const [made, setMade] = useState(1);
  const [how, setHow] = useState<'after' | 'together'>('after');
  const [staff, setStaff] = useState<string | null>(asked.staff);
  const [day, setDay] = useState<BusinessDate | null>(null);
  const [time, setTime] = useState<string | null>(null);
  // Until something is chosen: an empty pet to fill in, or nothing yet when their own pets are offered.
  const offered = (p: OnlinePet) => page.services.filter((s) => p.serviceIds.includes(s.id));
  const pets = typed ?? (known.length ? [] : [withServices(page, newPet('0'), asked.services)]);
  const ask = pets.flatMap((p) => unanswered(offered(p), p.addOnIds) ?? [])[0] ?? null;
  const change = (next: OnlinePet[]) => {
    setTime(null);
    setTyped(next);
  };
  const add = () => {
    change([...pets, newPet(String(made))]);
    setMade(made + 1);
  };
  // At home (Release 6B): the address and its travel fee, at each pet's price there, before the times.
  const home = useHomePart(slug, page, timesReady(pets) ? pets.flatMap((p) => p.serviceIds) : [], pets);
  const waits = home.stop;
  // One person goes to a home, and a groomer picked by name works alone: the pets one after the other.
  const several = pets.length > 1;
  const chooses = several && staff === null && !home.atHome;
  const way = chooses ? how : 'after';
  const slots = usePetSlots({ slug, date: ask ? null : day, how: way, employeeId: staff, home: home.atHome, pets });
  const book = useBookPets(slug);
  const policy = usePolicy(page.salon.policy);
  const form = useForm<Details>({
    resolver: zodResolver(schemaFor(page.salon.country_code)),
    defaultValues: { name: '', phone: '', notes: '' },
  });
  const chosen = pets.flatMap((p) => offered(p).map((s) => ({ ...onlinePrice(s, p, home.place), name: s.name })));
  const extras = pets.flatMap((p) => chosenAddOns(offered(p), p.addOnIds));
  const full = Boolean(page.salon.waitlist) && !home.atHome && !ask && timesReady(pets) && slots.data?.length === 0;
  const waitlist = useWaitlist(slug, full, day);
  const pickPlace = (place: Place) => {
    home.setPlace(place);
    // What isn't done there comes off.
    const there = bookable(page, place).map((s) => s.id);
    change(pets.map((p) => withServices(page, p, p.serviceIds.filter((id) => there.includes(id)))));
  };
  const names = [...new Set([...info.required_dog, ...info.required_cat])].join(', ');

  const submit = form.handleSubmit((v) => {
    const phone = phoneToSave(v.phone, page.salon.country_code) ?? v.phone;
    if (waitlist.offered && day) {
      waitlist.join.mutate({ pets: pets.map((p) => ({ ...visit(p), name: p.name.trim() })), employee_id: staff, day, name: v.name, phone, language: i18n.language });
      return;
    }
    if (!time || waits || !policy.ready) return;
    book.mutate(
      {
        starts_at: time,
        how: way,
        employee_id: staff,
        name: v.name,
        phone,
        notes: v.notes,
        language: i18n.language,
        link,
        pets,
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
          summary={
            chosen.length
              ? [
                  t('booking.servicesCount', { count: chosen.length }),
                  t('booking.minutes', { count: sum(chosen.map((c) => c.minutes)) + addOnsMinutes(extras) }),
                  formatMoney(sum(chosen.map((c) => c.price)) + addOnsPrice(extras) + home.fee, currency),
                ]
              : null
          }
          missing={(time || waitlist.offered) && !namesReady(pets) ? t('pets.online.nameNeeded') : null}
          onPress={submit}
          ready={Boolean(time) && waits === null && timesReady(pets)}
          loading={book.isPending || book.isSuccess}
          waitlist={waitlist}
          policy={policy}
        />
      }
      what={
        <>
          <SalonCard salon={page.salon} named={false} />
          <HoursNotices notices={page.salon.notices} today={page.salon.today} />
          {info.bring_record ? (
            <Card variant="tinted" testID="booking-bring-record">
              <Text>{t('pets.online.bring', { names })}</Text>
            </Card>
          ) : null}

          <PlacePicker part={home} onChange={pickPlace} />
          <OnlinePets page={page} info={info} currency={currency} place={home.place} known={known} pets={pets} onAdd={add} onChange={change} onTyped={setTyped} />

          {home.atHome ? (
            <View style={styles.section}>
              <SectionHeader title={t('homeVisits.online.where')} />
              <BookHome page={page} part={home} services={chosen.map((c) => c.name)} currency={currency} />
            </View>
          ) : null}
        </>
      }
      when={
        <>
          {page.staff.length ? (
            <View style={styles.section}>
              <SectionHeader title={t('booking.steps.staff')} />
              <StaffChips
                page={page}
                value={staff}
                onChange={(id) => {
                  setTime(null);
                  setStaff(id);
                }}
              />
            </View>
          ) : null}

          {chooses ? (
            <View style={styles.section}>
              <SectionHeader title={t('pets.visit.how')} />
              <SegmentTabs<'after' | 'together'>
                items={[
                  { key: 'after', label: t('pets.visit.after') },
                  { key: 'together', label: t('pets.visit.together') },
                ]}
                value={how}
                onChange={(h) => {
                  setTime(null);
                  setHow(h);
                }}
                testID="online-how"
              />
            </View>
          ) : null}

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
            first={!timesReady(pets) || !day ? t('pets.online.pickFirst') : null}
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
        </>
      }
      end={<PoweredBy slug={slug} />}
    />
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.md },
});
