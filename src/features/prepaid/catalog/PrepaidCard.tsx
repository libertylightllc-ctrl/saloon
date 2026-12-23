/**
 * One package or membership in its list (Release 3.1, part B): the name and price, what it includes, how long it lasts,
 * where it is sold, how many customers hold it (tap: who they are) and bought it; Edit, Delete and "⋯" (More Actions: Duplicate) while on
 * sale, Sell Again once it stopped selling.
 * testIDs: `<prefix>-row-<name>`, `-edit-`, `-delete-`, `-more-`, `-sell-again-`, `-counts-` (each with the name).
 */
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { useLocked } from '@/features/plan/locks';
import { formatMoney } from '@/lib/money';
import { spacing, useTheme } from '@/theme';
import { BottomSheet, Button, Card, Icon, IconButton, Text } from '@/ui';

import type { PrepaidCount } from '../api';

export type Prefix = 'package' | 'membership';

export function PrepaidCard({
  prefix,
  name,
  price,
  lines,
  count,
  stopped,
  onEdit,
  onDelete,
  onMore,
  onSellAgain,
  onHolders,
  selling,
}: {
  prefix: Prefix;
  name: string;
  price: number;
  /** What it includes, how long it lasts, where it is sold. */
  lines: string[];
  /** Missing when the counts could not be read: the line is left out. */
  count: PrepaidCount | null;
  stopped: boolean;
  onEdit: () => void;
  onDelete: () => void;
  onMore: () => void;
  onSellAgain: () => void;
  /** Who holds it (the counts line, tapped while someone does). */
  onHolders: () => void;
  selling: boolean;
}) {
  const locked = useLocked()(prefix === 'package' ? 'packages' : 'memberships');
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <Card padding={spacing.lg} testID={`${prefix}-row-${name}`}>
      <View style={styles.body}>
        <View style={styles.head}>
          <Text variant="h4" style={styles.flex}>
            {name}
          </Text>
          <Text variant="bodyStrong" tabular>
            {formatMoney(price)}
          </Text>
        </View>
        {lines.map((line, i) => (
          <Text key={i} variant="small" color="textSecondary">
            {line}
          </Text>
        ))}
        {count ? (
          <Pressable
            disabled={!count.active}
            onPress={onHolders}
            accessibilityRole={count.active ? 'button' : undefined}
            style={({ pressed }) => [styles.counts, pressed && styles.pressed]}
            testID={`${prefix}-counts-${name}`}
          >
            <Text
              variant="small"
              weight="semibold"
              color={count.active ? 'primaryText' : 'textSecondary'}
            >
              {t('prepaid.list.activeSold', { active: count.active, sold: count.sold })}
            </Text>
            {count.active ? (
              <Icon name="chevronRight" size={16} color={theme.colors.primaryText} />
            ) : null}
          </Pressable>
        ) : null}
        <View style={styles.actions}>
          {stopped ? locked ? null : (
            <Button
              label={t('prepaid.list.sellAgain')}
              icon="rotate"
              variant="secondary"
              size="sm"
              loading={selling}
              onPress={onSellAgain}
              testID={`${prefix}-sell-again-${name}`}
            />
          ) : (
            <>
              <Button
                label={t('common.edit')}
                icon="pencil"
                variant="secondary"
                size="sm"
                onPress={onEdit}
                testID={`${prefix}-edit-${name}`}
              />
              <Button
                label={t('compliance.delete')}
                icon="trash"
                variant="ghost"
                size="sm"
                onPress={onDelete}
                testID={`${prefix}-delete-${name}`}
              />
              <View style={styles.flex} />
              {locked ? null : (
                <IconButton
                  icon="ellipsis"
                  variant="plain"
                  size={36}
                  accessibilityLabel={t('prepaid.list.moreActions')}
                  onPress={onMore}
                  testID={`${prefix}-more-${name}`}
                />
              )}
            </>
          )}
        </View>
      </View>
    </Card>
  );
}

/** "⋯" More Actions: Duplicate opens the form filled in as "Name (Copy)"; nothing is saved until Save (choice 8). */
export function MoreActionsSheet({
  prefix,
  open,
  onClose,
  onDuplicate,
}: {
  prefix: Prefix;
  open: boolean;
  onClose: () => void;
  onDuplicate: () => void;
}) {
  const { t } = useTranslation();
  return (
    <BottomSheet open={open} onClose={onClose} title={t('prepaid.list.moreActions')}>
      <Button
        label={t('prepaid.list.duplicate')}
        icon="copy"
        variant="outline"
        onPress={onDuplicate}
        testID={`${prefix}-duplicate`}
      />
      <Button
        label={t('common.cancel')}
        variant="ghost"
        onPress={onClose}
        testID={`${prefix}-more-cancel`}
      />
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.xs },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  flex: { flex: 1 },
  counts: { flexDirection: 'row', alignItems: 'center', minHeight: 32, gap: spacing.xs },
  pressed: { opacity: 0.7 },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
});
