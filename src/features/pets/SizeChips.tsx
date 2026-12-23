/** The pet sizes a package's sessions are for (Release 6); none chosen: every size. */
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { spacing } from '@/theme';
import { Chip, Text } from '@/ui';

import { SIZES } from './petRules';

export function SizeChips({ value, onChange, testID }: { value: readonly string[]; onChange: (sizes: string[]) => void; testID: string }) {
  const { t } = useTranslation();
  return (
    <View style={styles.stack}>
      <Text variant="small" color="textOnTint">
        {t('pets.packageSizes')}
      </Text>
      <View style={styles.wrap}>
        {SIZES.map((s) => (
          <Chip
            key={s}
            label={t(`pets.size.${s}`)}
            selected={value.includes(s)}
            onPress={() => onChange(SIZES.filter((x) => (x === s ? !value.includes(s) : value.includes(x))))}
            testID={`${testID}-${s}`}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.xs },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
});
