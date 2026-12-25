import { StyleSheet, View } from 'react-native';

import { formatMoney } from '@/lib/money';
import { spacing } from '@/theme';
import { Text } from '@/ui';

/** A label and its amount; `indent`: a part of the line above. */
export function AmountRow({ label, value, strong, indent, testID }: { label: string; value: number; strong?: boolean; indent?: boolean; testID?: string }) {
  return (
    <View style={[styles.row, indent && styles.indent]}>
      <Text variant={strong ? 'bodyStrong' : 'body'} color={strong ? 'text' : 'textSecondary'} style={styles.flex}>
        {label}
      </Text>
      <Text variant={strong ? 'h4' : 'bodyStrong'} tabular testID={testID}>
        {formatMoney(value)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1 },
  indent: { paddingStart: spacing.lg },
});
