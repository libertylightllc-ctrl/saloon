import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { spacing, useTheme } from '@/theme';

import { Card } from './Card';
import { Text } from './Text';

/**
 * A titled group of MenuRows. On the grey work area the rows sit on a white card (as on the
 * Barber kit's Profile sheet); on the ladies white sheet they sit directly on it.
 */
export function MenuGroup({ title, children }: { title?: string; children: ReactNode }) {
  const theme = useTheme();
  const onCard = theme.variants.body === 'plain';
  return (
    <View style={styles.group}>
      {title ? (
        <Text variant="h4" weight="bold" accessibilityRole="header">
          {title}
        </Text>
      ) : null}
      {onCard ? (
        // A box of its own: Card's padding would win over one in its style.
        <Card padding={0}>
          <View style={styles.card}>{children}</View>
        </Card>
      ) : (
        children
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: spacing.sm },
  card: { paddingHorizontal: spacing.lg },
});
