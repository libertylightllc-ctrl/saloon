import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useOldVisits } from '@/features/import/api';
import { formatMoney } from '@/lib/money';
import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import { Card, ListRow, SectionHeader, StatusPill, Text } from '@/ui';

import { birthdayPattern } from './birthday';

/** Email, birthday, allergies and tags (Release 5), each only when there is something in it. */
export function CustomerBoxes({ customer }: { customer: { email?: string | null; birthday?: string | null; allergies?: string | null; tags?: string[] | null } }) {
  const { t } = useTranslation();
  const dates = useDates();
  const lines = (
    [
      ['allergies', customer.allergies],
      ['email', customer.email],
      ['birthday', customer.birthday ? dates.day(customer.birthday, birthdayPattern(customer.birthday)) : null],
    ] as const
  ).filter(([, value]) => value);
  const tags = customer.tags ?? [];
  if (!lines.length && !tags.length) return null;
  return (
    <Card variant="outlined" style={styles.card} testID="customer-boxes">
      {lines.map(([key, value]) => (
        <View key={key} testID={`customer-${key}`}>
          <Text variant="small" color="textSecondary">
            {t(`customers.fields.${key}`)}
          </Text>
          <Text variant={key === 'allergies' ? 'bodyStrong' : 'body'}>{value}</Text>
        </View>
      ))}
      {tags.length ? (
        <View testID="customer-tags">
          <Text variant="small" color="textSecondary">
            {t('customers.fields.tags')}
          </Text>
          <View style={styles.tags}>
            {tags.map((tag) => (
              <StatusPill key={tag} tone="neutral" label={tag} wrap />
            ))}
          </View>
        </View>
      ) : null}
    </Card>
  );
}

/** Past visits from the old app, apart from the salon's own: they are no sales and count for nothing. */
export function OldVisits({ customerId, enabled }: { customerId: string; enabled: boolean }) {
  const { t } = useTranslation();
  const dates = useDates();
  const visits = useOldVisits(customerId, enabled);
  if (!visits.data?.length) return null;
  return (
    <View style={styles.list} testID="customer-old-visits">
      <SectionHeader title={t('bring.oldVisits.title')} />
      <Text variant="small" color="textSecondary">
        {t('bring.oldVisits.hint')}
      </Text>
      {visits.data.map((v) => (
        <ListRow
          key={v.id}
          title={v.what || t('queue.noServices')}
          meta={[[dates.day(v.visited_on, 'd MMM yyyy'), v.staff_name].filter(Boolean).join(' · ')]}
          trailing={v.amount_minor === null ? undefined : <Text tabular>{formatMoney(Number(v.amount_minor))}</Text>}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginTop: spacing.xs },
  list: { gap: spacing.md },
});
