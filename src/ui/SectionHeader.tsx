import { Pressable, StyleSheet, View } from 'react-native';

import { spacing, useTheme } from '@/theme';

import { Text } from './Text';

export interface SectionHeaderProps {
  title: string;
  actionLabel?: string;
  onAction?: () => void;
  /** On the action button. */
  testID?: string;
}

/** "Categories · View all". */
export function SectionHeader({ title, actionLabel, onAction, testID }: SectionHeaderProps) {
  const theme = useTheme();
  return (
    <View style={styles.row}>
      <Text
        variant="h4"
        weight={theme.variants.sectionTitle}
        style={styles.title}
        accessibilityRole="header"
      >
        {title}
      </Text>
      {actionLabel ? (
        <Pressable onPress={onAction} accessibilityRole="button" hitSlop={14} testID={testID}>
          <Text variant="bodyStrong" color="primaryText">
            {actionLabel}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 28 },
  title: { flex: 1 },
});
