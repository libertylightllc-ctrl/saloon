import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';

import { brand } from '@/config/brand';
import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import { Card, FormError, SectionHeader, SwitchRow, Text } from '@/ui';

import { useMyConsents, useSetConsent } from './consents';

/**
 * Profile → Messages from Saloqo (still-open brief of 29 Nov 2026, Part 3.4): an owner's own yes or no to WhatsApp
 * messages (only with the number given at sign-up or in setup) and to marketing emails, and the terms they accepted.
 * Each change is kept by the server with its time.
 */
export function ConsentSection({ timeZone }: { timeZone: string }) {
  const { t } = useTranslation();
  const dates = useDates();
  const mine = useMyConsents();
  const set = useSetConsent();
  const c = mine.data;
  if (!c) return null;
  const since = (at: string | null) => (at ? t('profile.consents.since', { date: dates.at(at, timeZone, 'd MMM yyyy') }) : undefined);
  return (
    <>
      <SectionHeader title={t('profile.consents.title', { app: brand.appName })} />
      <Card style={styles.card} testID="profile-consents">
        {c.whatsapp_phone ? (
          <SwitchRow
            label={t('profile.consents.whatsapp', { phone: c.whatsapp_phone })}
            hint={c.whatsapp_ok ? since(c.whatsapp_at) : undefined}
            value={c.whatsapp_ok}
            onChange={(granted) => set.mutate({ kind: 'whatsapp', granted })}
            disabled={set.isPending}
            testID="profile-consent-whatsapp"
          />
        ) : (
          <Text variant="small" color="textSecondary">
            {t('profile.consents.noPhone')}
          </Text>
        )}
        <SwitchRow
          label={t('profile.consents.marketing', { app: brand.appName })}
          hint={c.marketing_ok ? since(c.marketing_at) : undefined}
          value={c.marketing_ok}
          onChange={(granted) => set.mutate({ kind: 'marketing', granted })}
          disabled={set.isPending}
          testID="profile-consent-marketing"
        />
        <FormError error={set.error} />
        <Text variant="small" color="textSecondary" testID="profile-consent-terms">
          {c.accepted_version && c.accepted_at
            ? t('profile.consents.terms', {
                version: dates.day(c.accepted_version, 'd MMM yyyy'),
                date: dates.at(c.accepted_at, timeZone, 'd MMM yyyy'),
              })
            : t('profile.consents.noTerms')}
        </Text>
      </Card>
    </>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md },
});
