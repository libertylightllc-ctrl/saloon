/**
 * saloqo.com/report-card/<token>: a pet's report card for the Pet Parent (Release 6B), in their language. It has the pet's
 * name, the salon, the note and the next date, and Book Again. No phone, price or surname; search engines are kept away.
 */
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Image, StyleSheet, View } from 'react-native';

import { salonName } from '@/features/queue/bookingMessage';
import { CardLanguage } from '@/features/card/CardLanguage';
import { logoUrl } from '@/features/settings/logo';
import { usePageMeta } from '@/lib/pageMeta';
import { useDates } from '@/lib/useDates';
import { BrandLook, spacing, ThemeProvider } from '@/theme';
import { Button, Card, EmptyState, HeaderBand, Icon, QueryState, Screen, Text } from '@/ui';

import { usePublicReportCard, type PublicReportCard } from './api';

export function ReportCardPage({ token }: { token: string }) {
  const { t } = useTranslation();
  const card = usePublicReportCard(token);
  usePageMeta(t('pets.card.page'), null, { noindex: true });
  return (
    <QueryState query={card}>
      {(c) =>
        c ? (
          <ThemeProvider mode={c.salon.mode}>
            <BrandLook>
              <CardLanguage language={c.language}>
                <Page card={c} />
              </CardLanguage>
            </BrandLook>
          </ThemeProvider>
        ) : (
          <BrandLook>
            <Screen header={<HeaderBand title={t('pets.card.page')} />}>
              <View testID="report-card-gone">
                <EmptyState illustration="no-results" message={t('pets.card.gone')} />
              </View>
            </Screen>
          </BrandLook>
        )
      }
    </QueryState>
  );
}

function Page({ card: c }: { card: PublicReportCard }) {
  const { t } = useTranslation();
  const router = useRouter();
  const dates = useDates();
  return (
    <Screen header={<HeaderBand title={t('pets.card.title', { name: c.pet_name })} subtitle={salonName(c.salon)} />}>
      <View style={styles.body} testID="public-report-card">
        {c.salon.logo_path ? <Image source={{ uri: logoUrl(c.salon.logo_path) }} style={styles.logo} resizeMode="contain" accessibilityLabel={salonName(c.salon)} /> : null}
        <Card variant="tinted" style={styles.card}>
          <View style={styles.row}>
            <Icon name="paw" size={28} />
            <View style={styles.flex}>
              <Text variant="h3">{c.pet_name}</Text>
              <Text color="textSecondary">{t('pets.card.visited', { date: dates.day(c.visited_on, 'EEEE d MMMM yyyy') })}</Text>
            </View>
          </View>
          {c.note ? <Text testID="report-card-note">{c.note}</Text> : null}
        </Card>
        {c.next_on ? (
          <Card variant="outlined" style={styles.card}>
            <Text variant="small" color="textSecondary">
              {t('pets.card.nextVisit')}
            </Text>
            <Text variant="h4" testID="report-card-next">
              {dates.day(c.next_on, 'EEEE d MMMM yyyy')}
            </Text>
            <Text variant="small" color="textSecondary">
              {t('pets.card.notBooked')}
            </Text>
          </Card>
        ) : null}
        {c.salon.slug ? (
          <Button label={t('pets.card.again')} icon="calendarPlus" onPress={() => router.push({ pathname: '/b/[slug]', params: { slug: c.salon.slug! } })} testID="report-card-again" />
        ) : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.xl },
  card: { gap: spacing.md, alignItems: 'stretch' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1, gap: 2 },
  logo: { width: 96, height: 64, alignSelf: 'center' },
});
