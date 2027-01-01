import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { AdminSalon } from '@/features/plan/api';
import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import { Button, FormError, Text } from '@/ui';

import { useSalonConsents, type OwnerConsents } from './privacyApi';
import { useConsoleTime } from './zone';

/**
 * Terms and consents on a salon's sheet (still-open brief of 29 Nov 2026, Part 3.4): for each of its owners, the terms
 * they accepted and when, their WhatsApp and marketing choices, and their last answers, each with its time.
 */
export function SalonConsents({ salon }: { salon: AdminSalon }) {
  const { t } = useTranslation();
  const owners = useSalonConsents(salon.business_id);
  return (
    <View style={styles.box} testID="console-consents">
      <Text variant="bodyStrong">{t('console.consents.title')}</Text>
      <FormError error={owners.error} />
      {owners.data?.length === 0 ? <Text color="textSecondary">{t('console.consents.none')}</Text> : null}
      {(owners.data ?? []).map((o, i) => (
        <Owner key={`${o.name}-${i}`} o={o} />
      ))}
    </View>
  );
}

function Owner({ o }: { o: OwnerConsents }) {
  const { t } = useTranslation();
  const dates = useDates();
  const [open, setOpen] = useState(false);
  const at = useConsoleTime().day;
  const day = (d: string) => dates.day(d, 'd MMM yyyy');
  const terms = !o.accepted_version || !o.accepted_at
    ? t('console.consents.noTerms')
    : t(o.needs_terms ? 'console.consents.termsOld' : 'console.consents.terms', { version: day(o.accepted_version), date: at(o.accepted_at) });
  const whatsapp = !o.whatsapp_phone
    ? t('console.consents.whatsappNoPhone')
    : o.whatsapp_ok && o.whatsapp_at
      ? t('console.consents.whatsappYes', { date: at(o.whatsapp_at) })
      : t('console.consents.whatsappNo');
  const marketing = o.marketing_ok && o.marketing_at ? t('console.consents.marketingYes', { date: at(o.marketing_at) }) : t('console.consents.marketingNo');
  return (
    <View style={styles.owner} testID={`console-consent-${o.name}`}>
      <Text variant="bodyStrong">{o.name}</Text>
      <Text variant="small">{terms}</Text>
      <Text variant="small">{whatsapp}</Text>
      <Text variant="small">{marketing}</Text>
      {o.history.length > 0 ? (
        <Button
          variant="ghost"
          size="sm"
          label={t(open ? 'console.consents.hideRecords' : 'console.consents.records', { count: o.history.length })}
          onPress={() => setOpen(!open)}
          testID={`console-consent-records-${o.name}`}
        />
      ) : null}
      {open
        ? o.history.map((h, i) => (
            <Text key={i} variant="small" color="textSecondary" testID="console-consent-record">
              {t('console.consents.record', {
                date: at(h.created_at),
                what:
                  h.kind === 'terms'
                    ? h.terms_page && h.privacy_page
                      ? t('console.consents.what.termsPages', { terms: day(h.terms_page), privacy: day(h.privacy_page) })
                      : t('console.consents.what.terms', { version: h.version ? day(h.version) : '—' })
                    : t(`console.consents.what.${h.kind}${h.granted ? 'Yes' : 'No'}`),
                how: t(`console.consents.how.${h.source}`),
              })}
            </Text>
          ))
        : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: spacing.md },
  owner: { gap: spacing.xs },
});
