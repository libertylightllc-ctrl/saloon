import { useRouter } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';

import { brand } from '@/config/brand';
import { useSession } from '@/features/auth/session';
import { useDates } from '@/lib/useDates';
import { spacing, useTheme } from '@/theme';
import { Button, Card, CheckRow, FormError, Text } from '@/ui';

import { useAcceptTerms, useMyConsents, type MyConsents } from './consents';

/**
 * New terms at sign-in (still-open brief of 29 Nov 2026, Part 3.4): an owner whose last accepted terms are not the
 * current ones sees them to accept before carrying on, with the two optional ticks (WhatsApp, marketing) as they last
 * chose, off unless they said yes. Staff logins never see it (their salon's owner accepted). If the check cannot be
 * read, the app carries on: the next sign-in asks again.
 */
export function TermsCheck({ children }: { children: ReactNode }) {
  const { session } = useSession();
  const email = session?.user.email ?? '';
  const owner = Boolean(email) && !email.endsWith('.staff.internal');
  const mine = useMyConsents(owner);
  return (
    <View style={styles.fill}>
      {children}
      {owner && mine.data?.needs_terms ? <TermsSheet c={mine.data} /> : null}
    </View>
  );
}

function TermsSheet({ c }: { c: MyConsents }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const dates = useDates();
  const router = useRouter();
  const { signOut } = useSession();
  const accept = useAcceptTerms();
  const [whatsapp, setWhatsapp] = useState(c.whatsapp_ok);
  const [marketing, setMarketing] = useState(c.marketing_ok);
  const date = dates.day(c.terms_version, 'd MMMM yyyy');
  const first = !c.accepted_version;
  return (
    <View style={[StyleSheet.absoluteFill, styles.cover, { backgroundColor: theme.colors.background }]} testID="terms-check">
      <ScrollView contentContainerStyle={styles.scroll}>
        <Card style={styles.card}>
          <Text variant="h3" accessibilityRole="header">
            {t(first ? 'legal.accept.titleFirst' : 'legal.accept.title')}
          </Text>
          <Text>{t(first ? 'legal.accept.bodyFirst' : 'legal.accept.body', { app: brand.appName, date })}</Text>
          <View style={styles.links}>
            <Button variant="secondary" size="sm" icon="fileText" label={t('legal.terms.title')} onPress={() => router.push('/terms')} testID="terms-check-terms" />
            <Button variant="secondary" size="sm" icon="fileText" label={t('legal.privacy.title')} onPress={() => router.push('/privacy')} testID="terms-check-privacy" />
          </View>
          {c.whatsapp_phone ? (
            <CheckRow label={t('legal.accept.whatsapp', { phone: c.whatsapp_phone })} value={whatsapp} onChange={setWhatsapp} testID="terms-check-whatsapp" />
          ) : null}
          <CheckRow label={t('legal.accept.marketing', { app: brand.appName })} value={marketing} onChange={setMarketing} testID="terms-check-marketing" />
          <Text variant="small" color="textSecondary">
            {t('legal.accept.optional')}
          </Text>
          <FormError error={accept.error} />
          <Button
            label={t('legal.accept.action')}
            loading={accept.isPending}
            onPress={() =>
              accept.mutate({
                version: c.terms_version,
                whatsapp: c.whatsapp_phone && whatsapp !== c.whatsapp_ok ? whatsapp : null,
                marketing: marketing !== c.marketing_ok ? marketing : null,
              })
            }
            testID="terms-check-accept"
          />
          <Button variant="ghost" size="sm" label={t('legal.accept.signOut')} onPress={() => void signOut()} testID="terms-check-sign-out" />
        </Card>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  cover: { zIndex: 100 },
  scroll: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.lg },
  card: { width: '100%', maxWidth: 560, gap: spacing.md },
  links: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
