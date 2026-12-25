/**
 * A pet salon's booking page (Release 6): one or more pets, each with its size and services, then who, a day and a time
 * all of them fit in. Someone who comes through their own private link picks the pets the salon knows; a phone number
 * alone never shows anybody's pets.
 */
import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { Place } from '@/features/home/homeBooking';
import { isCurrency } from '@/lib/currencies';
import type { BusinessDate } from '@/lib/dates';
import { formatMoney, sum } from '@/lib/money';
import { usePageMeta } from '@/lib/pageMeta';
import { phoneToSave } from '@/lib/phone';
import { spacing } from '@/theme';
import { Button, Card, FormError, HeaderBand, QueryState, Screen, SectionHeader, SegmentTabs, Text } from '@/ui';

import type { BookingPage } from './api';
import { BookHome, PlacePicker } from './BookHome';
import { DetailsFields, PoweredBy, schemaFor, type Details } from './BookingParts';
import { bookable, DayChips, StaffChips, TimeGrid } from './BookingPickers';
import { HoursNotices } from './HoursNotices';
import { bookingMeta } from './meta';
import { OnlinePets } from './OnlinePets';
import { namesReady, newPet, onlinePrice, timesReady, useBookPets, useKnownPets, usePetSlots, type OnlinePet, type PetPageInfo } from './petApi';
import { SalonCard } from './SalonCard';
import { useHomePart } from './useHomePart';

export function PetBookingForm({ slug, page, info, link }: { slug: string; page: BookingPage; info: PetPageInfo; link: string | null }) {
  const { t, i18n } = useTranslation();
  const meta = bookingMeta(page.salon, page.services, t as (key: string, values?: Record<string, unknown>) => string);
  usePageMeta(meta.title, meta.description);
  const router = useRouter();
  const currency = isCurrency(page.salon.currency) ? page.salon.currency : 'USD';
  const known = useKnownPets(link).data ?? [];
  const [typed, setTyped] = useState<OnlinePet[] | null>(null);
  const [made, setMade] = useState(1);
  const [how, setHow] = useState<'after' | 'together'>('after');
  const [staff, setStaff] = useState<string | null>(null);
  const [day, setDay] = useState<BusinessDate | null>(null);
  const [time, setTime] = useState<string | null>(null);
  // Until something is chosen: an empty pet to fill in, or nothing yet when their own pets are offered.
  const pets = typed ?? (known.length ? [] : [newPet('0')]);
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
  const slots = usePetSlots({ slug, date: day, how: way, employeeId: staff, home: home.atHome, pets });
  const book = useBookPets(slug);
  const form = useForm<Details>({
    resolver: zodResolver(schemaFor(page.salon.country_code)),
    defaultValues: { name: '', phone: '', notes: '' },
  });
  const chosen = pets.flatMap((p) => page.services.filter((s) => p.serviceIds.includes(s.id)).map((s) => ({ ...onlinePrice(s, p, home.place), name: s.name })));
  const pickPlace = (place: Place) => {
    home.setPlace(place);
    // What isn't done there comes off.
    const there = bookable(page, place).map((s) => s.id);
    change(pets.map((p) => ({ ...p, serviceIds: p.serviceIds.filter((id) => there.includes(id)) })));
  };
  const names = [...new Set([...info.required_dog, ...info.required_cat])].join(', ');

  const submit = form.handleSubmit((v) =>
    time &&
    !waits &&
    book.mutate(
      {
        starts_at: time,
        how: way,
        employee_id: staff,
        name: v.name,
        phone: phoneToSave(v.phone, page.salon.country_code) ?? v.phone,
        notes: v.notes,
        language: i18n.language,
        link,
        pets,
        ...home.input,
      },
      { onSuccess: (r) => router.replace({ pathname: '/booking/[token]', params: { token: r.token } }) },
    ),
  );

  return (
    <Screen
      header={<HeaderBand title={page.salon.business_name} subtitle={t('booking.title')} />}
      footer={
        <View style={styles.footer}>
          {chosen.length ? (
            <Text color="textSecondary" testID="booking-summary">
              {[t('booking.servicesCount', { count: chosen.length }), t('booking.minutes', { count: sum(chosen.map((c) => c.minutes)) }), formatMoney(sum(chosen.map((c) => c.price)) + home.fee, currency)].join(' · ')}
            </Text>
          ) : null}
          {time && !namesReady(pets) ? <Text color="textSecondary">{t('pets.online.nameNeeded')}</Text> : null}
          <Button label={t('booking.book')} onPress={submit} disabled={!time || waits !== null || !timesReady(pets) || !namesReady(pets)} loading={book.isPending} testID="booking-submit" />
        </View>
      }
    >
      <View style={styles.body}>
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

        <View style={styles.section}>
          <SectionHeader title={t('booking.steps.time')} />
          {!timesReady(pets) || !day ? (
            <Text color="textSecondary">{t('pets.online.pickFirst')}</Text>
          ) : waits ? (
            <Text color="textSecondary" testID="booking-home-first">{t('homeVisits.online.addressFirst')}</Text>
          ) : (
            <QueryState query={slots}>
              {(list) =>
                list.length ? (
                  <TimeGrid slots={list} day={day} timeZone={page.salon.timezone} value={time} onChange={setTime} />
                ) : (
                  <Text color="textSecondary" testID="booking-no-times">
                    {t('booking.noTimes')}
                  </Text>
                )
              }
            </QueryState>
          )}
        </View>

        <DetailsFields control={form.control} country={page.salon.country_code} />
        <FormError error={book.error} currency={currency} />
        <PoweredBy slug={slug} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing['2xl'] },
  section: { gap: spacing.md },
  footer: { gap: spacing.sm },
});
