/** On a customer's page under the buttons: what to be careful about, then the visits in one card (redesign, step 3). */
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { labelled } from '@/lib/punctuation';
import { useDates } from '@/lib/useDates';
import { semantic, spacing, useTheme } from '@/theme';
import { Card, FitText, Icon, StatusPill, Text } from '@/ui';

export function CareLine({ allergies, flags }: { allergies?: string | null; flags: readonly string[] }) {
  const { t, i18n } = useTranslation();
  const { radius } = useTheme();
  // The alert "Allergy" says nothing more once the allergies themselves are there.
  const others = allergies ? flags.filter((f) => f !== 'allergy') : flags;
  return (
    <>
      {allergies ? (
        <View
          style={[styles.care, { backgroundColor: semantic.warning.surface, borderColor: semantic.warning.border, borderRadius: radius.md }]}
          testID="customer-allergies"
        >
          <Icon name="alert" size={20} color={semantic.warning.pressed} />
          <Text weight="semibold" style={[styles.flex, { color: semantic.warning.pressed }]}>
            {labelled(t('customers.fields.allergies'), allergies, i18n.language)}
          </Text>
        </View>
      ) : null}
      {others.length ? (
        <View style={styles.wrap}>
          {others.map((f) => (
            <StatusPill key={f} tone="warning" label={t(`customers.risk.${f}` as 'customers.risk.allergy')} />
          ))}
        </View>
      ) : null}
    </>
  );
}

export function VisitNumbers({ visits, last, noShows }: { visits: number; last: string | null; noShows?: number }) {
  const { t } = useTranslation();
  const dates = useDates();
  const { business } = useWorkspace();
  const all: [string, string, string][] = [
    ['customer-visits', t('customers.visits'), String(visits)],
    ['customer-last-visit', t('customers.lastVisit'), last ? dates.at(new Date(last), business.timezone, 'd MMM') : '—'],
  ];
  if (noShows !== undefined) all.push(['customer-no-shows', t('customers.noShowsLabel'), String(noShows)]);
  return (
    <Card style={styles.numbers}>
      {all.map(([id, label, value]) => (
        <View key={id} style={styles.number} testID={id}>
          <FitText variant="h3" weight="bold" align="center" tabular testID={`${id}-value`}>
            {value}
          </FitText>
          <Text variant="small" color="textSecondary" align="center">
            {label}
          </Text>
        </View>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  care: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderWidth: 1 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  numbers: { flexDirection: 'row', gap: spacing.sm },
  number: { flex: 1, minWidth: 0, gap: 2 },
});
