import { useContext, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { spacing, useTheme } from '@/theme';

import { Button } from './Button';
import { Card } from './Card';
import { Icon, type IconName } from './Icon';
import { ILLUSTRATION_ICON, type IllustrationName } from './Illustration';
import { EmptyHelpContext } from './layoutContext';
import { Text } from './Text';

export interface EmptyStateProps {
  illustration: IllustrationName;
  /** The page's own sign, instead of the illustration's. */
  icon?: IconName;
  /** One line that says what is missing: "No suppliers yet." */
  message: string;
  /** What the page is for, once something is there. With it "How It Works" opens this page's help. */
  hint?: string;
  actionLabel?: string;
  onAction?: () => void;
  /** Under the card: a few ways to start. */
  children?: ReactNode;
}

/** Every empty page (owner, 29 Dec 2026): a sign, what is missing, what it is good for, and the next step. */
export function EmptyState({ illustration, icon, message, hint, actionLabel, onAction, children }: EmptyStateProps) {
  const { colors } = useTheme();
  const help = useContext(EmptyHelpContext);
  return (
    <View style={styles.wrap}>
      <Card style={styles.card} testID="empty-state">
        <View style={[styles.sign, { backgroundColor: colors.primary50 }]}>
          <Icon name={icon ?? ILLUSTRATION_ICON[illustration]} size={34} color={colors.primary500} />
        </View>
        <Text variant={hint ? 'h2' : 'h4'} align="center" style={styles.words}>
          {message}
        </Text>
        {hint ? (
          <Text align="center" color="textSecondary" style={styles.words}>
            {hint}
          </Text>
        ) : null}
        {actionLabel ? (
          <View style={styles.action}>
            <Button label={actionLabel} onPress={onAction} />
          </View>
        ) : null}
        {hint ? help : null}
      </Card>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.lg },
  card: { alignItems: 'center', gap: spacing.sm, paddingTop: 28, paddingBottom: spacing.xl },
  sign: { width: 72, height: 72, borderRadius: 24, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.sm },
  words: { maxWidth: 300 },
  action: { width: '100%', maxWidth: 360, marginTop: spacing.sm },
});
