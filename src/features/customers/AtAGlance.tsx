/** On a customer's page under the buttons: what to be careful about, then the visits in one card (redesign, step 3). */
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { labelled } from '@/lib/punctuation';
import { useDates } from '@/lib/useDates';
import { semantic, spacing, useTheme } from '@/theme';
import { Card, FitText, Icon, StatusPill, Text } from '@/ui';

export function CareLine({ avoid, allergies, flags }: { avoid?: string | null; allergies?: string | null; flags: readonly string[] }) {
  const { t, i18n } = useTranslation();
  const { radius } = useTheme();
  // "Ask Which Products To Avoid" says nothing more once the product, or an old note, is there. The old alert "Allergy"
  // means the same question now, so both are one.
  const asks = flags.some((f) => f === 'allergy' || f === 'ask_products') && !avoid && !allergies;
  const others = [...(asks ? ['ask_products'] : []), ...flags.filter((f) => f !== 'allergy' && f !== 'ask_products')];
  const lines = [
    avoid ? { id: 'customer-avoid', text: labelled(t('customers.fields.avoid'), avoid, i18n.language) } : null,
    allergies ? { id: 'customer-allergies', text: labelled(t('customers.oldAllergy.title'), allergies, i18n.language) } : null,
  ].filter((l) => l !== null);
  return (
    <>
      {lines.map((line) => (
        <View
          key={line.id}
          style={[styles.care, { backgroundColor: semantic.warning.surface, borderColor: semantic.warning.border, borderRadius: radius.md }]}
          testID={line.id}
        >
          <Icon name="alert" size={20} color={semantic.warning.pressed} />
          <Text weight="semibold" style={[styles.flex, { color: semantic.warning.pressed }]}>
            {line.text}
          </Text>
        </View>
      ))}
      {others.length ? (
        <View style={styles.wrap}>
          {others.map((f) => (
            <StatusPill key={f} tone="warning" label={t(`customers.risk.${f}` as 'customers.risk.ask_products')} />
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
