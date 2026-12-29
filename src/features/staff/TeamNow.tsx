/** Who is here now, in four numbers (redesign, step 6). */
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { spacing } from '@/theme';
import { Card, Text } from '@/ui';

import type { AttendanceRow } from './api';
import { countTeam } from './countTeam';

export function TeamNow({ rows }: { rows: readonly AttendanceRow[] }) {
  const { t } = useTranslation();
  const now = countTeam(rows);
  const parts = [
    { key: 'in', n: now.working, label: t('staff.workingNow') },
    { key: 'break', n: now.onBreak, label: t('attendance.status.on_break') },
    { key: 'off', n: now.off, label: t('attendance.status.off') },
    { key: 'others', n: now.others, label: t('staff.othersNow') },
  ];
  return (
    <View style={styles.row}>
      {parts.map((p) => (
        <Card key={p.key} style={styles.card}>
          <Text variant="h3" weight="bold" align="center" tabular testID={`staff-${p.key}-value`}>
            {String(p.n)}
          </Text>
          <Text variant="small" color="textSecondary" align="center">
            {p.label}
          </Text>
        </Card>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  // Four in a row; two by two with large text or long words.
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  card: { flexGrow: 1, flexBasis: '20%', minWidth: 76, gap: 2, paddingHorizontal: spacing.xs, paddingVertical: spacing.md },
});
