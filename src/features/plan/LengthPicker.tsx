import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { spacing, tapTarget, useTheme } from '@/theme';
import { Text } from '@/ui';

import { PLAN_LENGTHS, type PlanLength } from './offersApi';

/** 3, 6 or 12 months side by side, each with its saving under it: all three fit a 320-px phone, so none is missed. */
export function LengthPicker({ value, onChange }: { value: PlanLength; onChange: (m: PlanLength) => void }) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  return (
    <View style={styles.row} accessibilityRole="radiogroup" testID="plan-length">
      {PLAN_LENGTHS.map((m) => {
        const label = t(`plan.length.${m}`);
        const [months, saving] = label.split(' · ');
        const on = m === value;
        return (
          <Pressable
            key={m}
            onPress={() => onChange(m)}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            accessibilityLabel={label}
            testID={`plan-length-${m}`}
            style={[
              styles.cell,
              {
                borderRadius: radius.sm,
                borderColor: on ? colors.primary500 : colors.border,
                backgroundColor: on ? colors.primary50 : colors.surface,
              },
            ]}
          >
            <Text variant="small" align="center" weight={on ? 'semibold' : 'regular'} tabular>
              {months}
            </Text>
            {saving ? (
              <Text variant="small" align="center" color="textSecondary" tabular>
                {saving}
              </Text>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.sm },
  cell: {
    flex: 1,
    minHeight: tapTarget,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.xs,
  },
});
