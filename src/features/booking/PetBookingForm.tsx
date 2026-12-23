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

import { dialCodeOf } from '@/lib/countries';
import { isCurrency } from '@/lib/currencies';
import type { BusinessDate } from '@/lib/dates';
import { formatMoney, sum } from '@/lib/money';
import { usePageMeta } from '@/lib/pageMeta';
import { phoneToSave } from '@/lib/phone';
import { spacing } from '@/theme';
import { Button, Card, Chip, FormError, HeaderBand, QueryState, Screen, SectionHeader, SegmentTabs, Text } from '@/ui';

import type { BookingPage } from './api';
import { DetailsFields, PoweredBy, schemaFor, type Details } from './BookingParts';
import { DayChips, StaffChips, TimeGrid } from './BookingPickers';
import { HoursNotices } from './HoursNotices';
import { bookingMeta } from './meta';
import { OnlinePetCard } from './OnlinePetCard';
import { knownPet, MAX_PETS, namesReady, newPet, onlinePrice, timesReady, useBookPets, useKnownPets, usePetSlots, type OnlinePet, type PetPageInfo } from './petApi';
import { SalonCard } from './SalonCard';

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
  // A groomer picked by name does the pets one after the other.
  const several = pets.length > 1;
  const way = several && staff === null ? how : 'after';
  const slots = usePetSlots({ slug, date: day, how: way, employeeId: staff, pets });
  const book = useBookPets(slug);
  const form = useForm<Details>({
    resolver: zodResolver(schemaFor(page.salon.country_code)),
    defaultValues: { name: '', phone: `+${dialCodeOf(page.salon.country_code)} `, notes: '' },
  });
  const chosen = pets.flatMap((p) => page.services.filter((s) => p.serviceIds.includes(s.id)).map((s) => onlinePrice(s, p)));
  const names = [...new Set([...info.required_dog, ...info.required_cat])].join(', ');

  const submit = form.handleSubmit((v) =>
    time &&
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
              {[t('booking.servicesCount', { count: chosen.length }), t('booking.minutes', { count: sum(chosen.map((c) => c.minutes)) }), formatMoney(sum(chosen.map((c) => c.price)), currency)].join(' · ')}
            </Text>
          ) : null}
          {time && !namesReady(pets) ? <Text color="textSecondary">{t('pets.online.nameNeeded')}</Text> : null}
          <Button label={t('booking.book')} onPress={submit} disabled={!time || !timesReady(pets) || !namesReady(pets)} loading={book.isPending} testID="booking-submit" />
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

        <View style={styles.section}>
          <SectionHeader title={t('pets.online.title')} />
          {page.salon.tax_added ? (
            <Text variant="small" color="textSecondary">
              {t('booking.taxAdded', { tax: page.salon.tax_name })}
            </Text>
          ) : null}
          {known.length ? (
            <View style={styles.wrap}>
              {known.map((k) => {
                const on = pets.some((p) => p.petId === k.id);
                return (
                  <Chip
                    key={k.id}
                    icon="paw"
                    label={k.name}
                    selected={on}
                    onPress={() => (on ? change(pets.filter((p) => p.petId !== k.id)) : pets.length < MAX_PETS && change([...pets, knownPet(k)]))}
                    testID={`online-known-${k.name}`}
                  />
                );
              })}
            </View>
          ) : null}
          {pets.map((p, i) => (
            <OnlinePetCard
              key={p.key}
              pet={p}
              n={i + 1}
              page={page}
              info={info}
              currency={currency}
              onChange={(patch) => {
                const next = pets.map((x) => (x.key === p.key ? { ...x, ...patch } : x));
                // A name or a breed doesn't change the time; anything else can.
                if ('name' in patch || 'breed' in patch) setTyped(next);
                else change(next);
              }}
              onRemove={several || known.length ? () => change(pets.filter((x) => x.key !== p.key)) : undefined}
            />
          ))}
          {pets.length < MAX_PETS ? <Button label={t('pets.online.another')} icon="plus" variant="secondary" onPress={add} testID="online-add-pet" /> : null}
        </View>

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

        {several && staff === null ? (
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

        <DetailsFields control={form.control} />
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
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
