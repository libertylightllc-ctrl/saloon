/** The booking page's last steps, the same for every salon: the customer's details, and "Booked with Saloqo". */
import type { Control } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { z } from 'zod';

import { brand } from '@/config/brand';
import { dialCodeOf } from '@/lib/countries';
import { phoneOk } from '@/lib/phone';
import { spacing } from '@/theme';
import { BrandMark, Button, FormTextField, SectionHeader } from '@/ui';

/** The number is needed, and checked for the salon's country as everywhere (F1). */
export const schemaFor = (country: string) =>
  z.object({
    name: z.string().trim().min(2, 'validation.name').max(80, 'validation.tooLong'),
    phone: z.string().trim().refine((v) => v !== '' && phoneOk(v, country), 'validation.phone'),
    notes: z.string().trim().max(300, 'validation.tooLong'),
  });
export type Details = z.infer<ReturnType<typeof schemaFor>>;

/**
 * The number box starts empty, with the salon's country code only as a hint: a full "+971…" typed or filled in by the
 * phone after a code already there would be refused. Without a code, the salon's own country counts.
 */
export function DetailsFields({ control, country }: { control: Control<Details>; country: string }) {
  const { t } = useTranslation();
  return (
    <View style={styles.section}>
      <SectionHeader title={t('booking.steps.details')} />
      <FormTextField control={control} name="name" label={t('booking.fields.name')} autoComplete="name" />
      <FormTextField
        control={control}
        name="phone"
        label={t('booking.fields.phone')}
        hint={t('booking.fields.phoneHint')}
        keyboardType="phone-pad"
        autoComplete="tel"
        placeholder={`+${dialCodeOf(country)}`}
      />
      <FormTextField control={control} name="notes" label={t('booking.fields.notes')} maxLength={300} />
    </View>
  );
}

/** Every booking page tells other salon owners where it comes from (website brief 5.1): "Booked with Saloqo" beside
    the mark (redesign brief, Part 4). */
export function PoweredBy({ slug }: { slug: string }) {
  const { t } = useTranslation();
  return (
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
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.md },
  poweredBy: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs },
});
