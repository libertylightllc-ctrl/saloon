import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { spacing, useTheme } from '@/theme';

import { Icon } from './Icon';
import { Text } from './Text';

/** One line that opens to what is used now and then. `startOpen`: open by itself, until the person closes it. */
export function Fold({ title, testID, startOpen = false, children }: { title: string; testID: string; startOpen?: boolean; children: ReactNode }) {
  const { colors, radius } = useTheme();
  const [chosen, setOpen] = useState<boolean | null>(null);
  // Kept open once it was: what is inside may still be saving when its reason to be open is gone.
  if (chosen === null && startOpen) setOpen(true);
  const open = chosen ?? startOpen;
  return (
    <View style={styles.body}>
      <Pressable
        onPress={() => setOpen(!open)}
        accessibilityRole="button"
        aria-expanded={open}
        testID={testID}
        style={({ pressed }) => [styles.head, { backgroundColor: colors.surface, borderRadius: radius.card }, pressed && styles.pressed]}
      >
        <Text weight="semibold" style={styles.flex}>
          {title}
        </Text>
        <View style={open ? styles.up : undefined}>
          <Icon name="chevronDown" size={20} color={colors.textSecondary} />
        </View>
      </Pressable>
      {open ? children : null}
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.md },
  head: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
  flex: { flex: 1 },
  up: { transform: [{ rotate: '180deg' }] },
  pressed: { opacity: 0.8 },
});
