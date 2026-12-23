/**
 * saloqo.com/b/<link>: a salon's booking page (owner, 2026-10-20). Anyone can open it — no account, no download: pick
 * services, who (or anyone), a day and a free time, then a name and phone number. In the salon's own look (Gents or
 * Ladies) and the visitor's language. The booking lands in the salon's queue at once.
 */
import { zodResolver } from '@hookform/resolvers/zod';
import { Redirect, useRouter } from 'expo-router';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { z } from 'zod';

import { brand } from '@/config/brand';
import type { Place } from '@/features/home/homeBooking';
import { useHideBootShell } from '@/lib/bootShell';
import { dialCodeOf } from '@/lib/countries';
import { usePageMeta } from '@/lib/pageMeta';
import { isCurrency } from '@/lib/currencies';
import type { BusinessDate } from '@/lib/dates';
import { formatMoney, sum } from '@/lib/money';
import { phoneOk, phoneToSave } from '@/lib/phone';
import { BrandLook, spacing, ThemeProvider } from '@/theme';
import { BrandMark, Button, EmptyState, FormError, FormTextField, HeaderBand, QueryState, Screen, SectionHeader, SegmentTabs, Text } from '@/ui';

import { useBook, useBookingLinkStatus, useBookingPage, useBookingSlots, type BookingPage } from './api';
import { BookHome } from './BookHome';
import { bookable, DayChips, ServiceList, StaffChips, TimeGrid } from './BookingPickers';
import { HoursNotices } from './HoursNotices';
import { bookingMeta } from './meta';
import { SalonCard } from './SalonCard';
import { useHomePart } from './useHomePart';

/** The number is needed, and checked for the salon's country as everywhere (F1). */
const schemaFor = (country: string) =>
  z.object({
    name: z.string().trim().min(2, 'validation.name').max(80, 'validation.tooLong'),
    phone: z.string().trim().refine((v) => v !== '' && phoneOk(v, country), 'validation.phone'),
    notes: z.string().trim().max(300, 'validation.tooLong'),
  });
type Details = z.infer<ReturnType<typeof schemaFor>>;

export function BookingScreen({ slug }: { slug: string }) {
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
            <BrandLook>
              <BookingForm slug={slug} page={p} />
            </BrandLook>
          </ThemeProvider>
        ) : link.isPending ? null : (
          <Screen header={<HeaderBand title={t('booking.title')} />}>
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

function BookingForm({ slug, page }: { slug: string; page: BookingPage }) {
  const { t, i18n } = useTranslation();
  // "Book at Al Barsha Gents, Dubai – Saloqo", "Book Beard trim, Haircut … at Al Barsha Gents online." (as the link preview).
  const meta = bookingMeta(page.salon, page.services, t as (key: string, values?: Record<string, unknown>) => string);
  usePageMeta(meta.title, meta.description);
  const router = useRouter();
  const currency = isCurrency(page.salon.currency) ? page.salon.currency : 'USD';
  const [services, setServices] = useState<string[]>([]);
  const [staff, setStaff] = useState<string | null>(null);
  const [day, setDay] = useState<BusinessDate | null>(null);
  const [time, setTime] = useState<string | null>(null);
  const home = useHomePart(slug, page, services);
  const slots = useBookingSlots(slug, day, services, staff, home.atHome);
  const book = useBook(slug);
  const form = useForm<Details>({
    resolver: zodResolver(schemaFor(page.salon.country_code)),
    defaultValues: { name: '', phone: `+${dialCodeOf(page.salon.country_code)} `, notes: '' },
  });


  const chosen = bookable(page, home.place).filter((s) => services.includes(s.id));
  const total = sum(chosen.map((s) => s.price_minor)) + home.fee;
  const minutes = sum(chosen.map((s) => s.duration_min ?? 0));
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

  const submit = form.handleSubmit((v) =>
    time &&
    !waits &&
    book.mutate(
      {
        service_ids: services,
        employee_id: staff,
        starts_at: time,
        name: v.name,
        phone: phoneToSave(v.phone, page.salon.country_code) ?? v.phone,
        notes: v.notes,
        // Release 1: reminders go out in the language the customer booked in.
        language: i18n.language,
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
              {[t('booking.servicesCount', { count: chosen.length }), minutes ? t('booking.minutes', { count: minutes }) : null, formatMoney(total, currency)]
                .filter(Boolean)
                .join(' · ')}
            </Text>
          ) : null}
          <Button label={t('booking.book')} onPress={submit} disabled={!time || waits !== null} loading={book.isPending} testID="booking-submit" />
        </View>
      }
    >
      <View style={styles.body}>
        <SalonCard salon={page.salon} named={false} />
        <HoursNotices notices={page.salon.notices} today={page.salon.today} />

        {home.offered && !home.onlyHome ? (
          <View style={styles.section}>
            <SectionHeader title={t('homeVisits.online.place')} />
            <SegmentTabs<Place>
              items={[
                { key: 'salon', label: t('homeVisits.places.salon') },
                { key: 'home', label: t('homeVisits.places.home') },
              ]}
              value={home.place}
              onChange={pickPlace}
              testID="booking-place"
            />
          </View>
        ) : null}

        <View style={styles.section}>
          <SectionHeader title={t('booking.steps.services')} />
          {page.salon.tax_added ? (
            <Text variant="small" color="textSecondary">
              {t('booking.taxAdded', { tax: page.salon.tax_name })}
            </Text>
          ) : null}
          <ServiceList page={page} currency={currency} picked={services} onToggle={toggle} place={home.place} />
        </View>

        {home.atHome ? (
          <View style={styles.section}>
            <SectionHeader title={t('homeVisits.online.where')} />
            <BookHome page={page} part={home} services={chosen.map((s) => s.name)} currency={currency} />
          </View>
        ) : null}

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

        <View style={styles.section}>
          <SectionHeader title={t('booking.steps.time')} />
          {!services.length || !day ? (
            <Text color="textSecondary">{t('booking.pickFirst')}</Text>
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

        <View style={styles.section}>
          <SectionHeader title={t('booking.steps.details')} />
          <FormTextField control={form.control} name="name" label={t('booking.fields.name')} autoComplete="name" />
          <FormTextField
            control={form.control}
            name="phone"
            label={t('booking.fields.phone')}
            hint={t('booking.fields.phoneHint')}
            keyboardType="phone-pad"
            autoComplete="tel"
          />
          <FormTextField control={form.control} name="notes" label={t('booking.fields.notes')} maxLength={300} />
        </View>
        <FormError error={book.error} currency={currency} />
        {/* Every booking page tells other salon owners where it comes from (website brief 5.1): "Booked with Saloqo"
            beside the mark (redesign brief, Part 4). */}
        <View style={styles.poweredBy}>
          <BrandMark size={20} />
          <Button
            label={t('booking.poweredBy', { app: brand.appName })}
            variant="ghost"
            size="sm"
            href={`${brand.website}/?ref=booking&salon=${encodeURIComponent(slug)}`}
            external
            testID="booking-powered-by"
          />
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing['2xl'] },
  section: { gap: spacing.md },
  footer: { gap: spacing.sm },
  poweredBy: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs },
});
