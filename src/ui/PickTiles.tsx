/** Big choices with a picture, three to a row (redesign, step 4): the first six, and the rest behind "All 18". */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { spacing, useTheme } from '@/theme';

import { chosenProps } from './chosen';
import { Icon, type IconName } from './Icon';
import { firstTiles } from './firstTiles';
import { SectionHeader } from './SectionHeader';
import { Text } from './Text';

export interface PickTile {
  key: string;
  label: string;
  icon: IconName;
  testID?: string;
}

export function PickTiles({
  title,
  items,
  value,
  onChange,
  add,
  testID,
}: {
  title: string;
  items: readonly PickTile[];
  value: string | null;
  onChange: (key: string) => void;
  /** "New Category", last, when all are shown. */
  add?: { label: string; onPress: () => void; testID: string };
  testID: string;
}) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const [all, setAll] = useState(false);
  const shown = all ? items : firstTiles(items, value);
  const more = shown.length < items.length || (add !== undefined && !all);
  const tile = (x: PickTile, on: boolean, onPress: () => void) => (
    <Pressable
      key={x.key}
      onPress={onPress}
      accessibilityRole="button"
      {...chosenProps(on)}
      testID={x.testID}
      style={({ pressed }) => [
        styles.tile,
        {
          borderRadius: radius.md,
          backgroundColor: on ? colors.primary50 : colors.surface,
          borderColor: on ? colors.primary500 : colors.surface,
        },
        pressed && styles.pressed,
      ]}
    >
      <Icon name={x.icon} size={20} color={on ? colors.primaryText : colors.textSecondary} />
      <Text variant="small" weight="semibold" align="center" color={on ? 'primaryText' : 'text'}>
        {x.label}
      </Text>
    </Pressable>
  );
  return (
    <View style={styles.box}>
      <SectionHeader
        title={title}
        actionLabel={more ? t('common.allCount', { n: items.length }) : undefined}
        onAction={() => setAll(true)}
        testID={`${testID}-all`}
      />
      <View style={styles.grid}>
        {shown.map((x) => tile(x, x.key === value, () => onChange(x.key)))}
        {add && all ? tile({ key: '+', label: add.label, icon: 'plus', testID: add.testID }, false, add.onPress) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: spacing.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  tile: {
    flexBasis: '30%',
    flexGrow: 1,
    minWidth: 0,
    minHeight: 76,
    borderWidth: 1.5,
    paddingHorizontal: spacing.xs,
    paddingVertical: spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  pressed: { opacity: 0.8 },
});
