/** Small pieces every Home is made of (design step 2, 29 Dec 2026): number tiles, the tiles that open something, lists in one card. */
import { useRouter, type Href } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { spacing, useTheme } from '@/theme';
import { Card, FitText, Icon, SectionHeader, Text, type IconName } from '@/ui';

/** A number with its name above and a note below; two side by side on a phone. */
export function NumberTile({ label, value, sub, style, testID }: { label: string; value: string; sub?: string; style?: StyleProp<ViewStyle>; testID?: string }) {
  return (
    <Card style={[styles.tile, style]} testID={testID}>
      <Text variant="small" color="textSecondary">
        {label}
      </Text>
      <FitText variant="h2" weight="bold" tabular testID={testID ? `${testID}-value` : undefined}>
        {value}
      </FitText>
      {sub ? (
        <Text variant="small" color="textSecondary" testID={testID ? `${testID}-sub` : undefined}>
          {sub}
        </Text>
      ) : null}
    </Card>
  );
}

export interface QuickTile {
  key: string;
  icon: IconName;
  label: string;
  href: Href;
}

/** The everyday actions: white tiles, never a sliding or cut-off row. Up to five side by side, six in two rows. */
export function QuickTiles({ tiles, wide }: { tiles: QuickTile[]; wide?: boolean }) {
  const { colors, radius } = useTheme();
  const router = useRouter();
  const perRow = !wide && tiles.length <= 5 ? tiles.length : 3;
  return (
    <View style={styles.quick}>
      {tiles.map((q) => (
        <View key={q.key} style={[styles.quickCell, { width: `${100 / perRow}%` }]}>
          <Pressable
            onPress={() => router.push(q.href)}
            accessibilityRole="button"
            accessibilityLabel={q.label}
            testID={`home-quick-${q.key}`}
            style={({ pressed }) => [styles.quickTile, { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.card }, pressed && styles.pressed]}
          >
            <Icon name={q.icon} size={24} color={colors.primaryText} />
            {/* Two lines, not "…": the agreed words are longer in some languages. */}
            <Text variant="micro" weight="semibold" color="primaryText" align="center" numberOfLines={2}>
              {q.label}
            </Text>
          </Pressable>
        </View>
      ))}
    </View>
  );
}

/** A title with its link, and one white card whose rows are divided by lines. */
export function ListCard({ title, actionLabel, onAction, children, testID }: { title?: string; actionLabel?: string; onAction?: () => void; children: ReactNode[]; testID?: string }) {
  const { colors } = useTheme();
  const rows = children.filter(Boolean);
  return (
    <View style={styles.block} testID={testID}>
      {title ? <SectionHeader title={title} actionLabel={actionLabel} onAction={onAction} /> : null}
      {/* A box of its own: Card's padding would win over one in its style. */}
      <Card padding={0}>
        <View style={styles.list}>
          {rows.map((row, i) => (
            <View key={i} style={i ? { borderTopWidth: 1, borderTopColor: colors.divider } : undefined}>
              {row}
            </View>
          ))}
        </View>
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: spacing.md },
  tile: { gap: 2, flexGrow: 1 },
  quick: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -spacing.xs, rowGap: spacing.sm },
  quickCell: { paddingHorizontal: spacing.xs },
  quickTile: { minHeight: 76, borderWidth: 1, paddingHorizontal: 2, paddingVertical: spacing.sm, alignItems: 'center', justifyContent: 'center', gap: 6 },
  pressed: { opacity: 0.7 },
  list: { paddingHorizontal: spacing.lg },
});
