import { StyleSheet, View } from 'react-native';

import { formatMoney } from '@/lib/money';
import { spacing } from '@/theme';
import { Text } from '@/ui';

/** A label and its amount; `indent`: a part of the line above; `note`: a small line under the label. */
export function AmountRow({ label, note, value, strong, indent, testID }: { label: string; note?: string; value: number; strong?: boolean; indent?: boolean; testID?: string }) {
  return (
    <View style={[styles.row, indent && styles.indent]}>
      <View style={styles.flex}>
        <Text variant={strong ? 'bodyStrong' : 'body'} color={strong ? 'text' : 'textSecondary'}>
          {label}
        </Text>
        {note ? (
          <Text variant="small" color="textSecondary">
            {note}
          </Text>
        ) : null}
      </View>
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
