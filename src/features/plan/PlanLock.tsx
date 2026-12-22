/**
 * What Starter does not include (22 Dec 2026): "Part Of Advanced", with Upgrade for the owner on the website (the phone
 * apps may not talk about paying: store rules). Ways to add something new are hidden; what is already there stays open
 * to read. The database refuses new records by itself (migration 182), so these only explain it.
 */
import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { can } from '@/lib/permissions';
import { spacing, useTheme } from '@/theme';
import { Button, Card, HeaderBand, Icon, Screen, ScreenNoticeContext, Text } from '@/ui';

import type { LockedFeature } from './api';
import { useLocked } from './locks';
import { canOfferPlans } from './storePolicy';

/** The card: which feature, and Upgrade. */
export function LockCard({ feature }: { feature: LockedFeature }) {
  const { t } = useTranslation();
  const router = useRouter();
  const theme = useTheme();
  const { role } = useWorkspace();
  const upgrade = canOfferPlans && can(role, 'requestPlan');
  return (
    <Card variant="tinted" style={styles.card} testID={`locked-${feature}`}>
      <View style={styles.row}>
        <Icon name="lock" size={20} color={theme.colors.primaryText} />
        <View style={styles.flex}>
          <Text variant="h4">{t('plan.locked.title')}</Text>
          <Text color="textSecondary">
            {t('plan.locked.body', { feature: t(`plan.features.${feature}`) })}
          </Text>
        </View>
      </View>
      {upgrade ? (
        <Button
          label={t('plan.locked.action')}
          size="md"
          onPress={() => router.push('/plan')}
          testID={`upgrade-${feature}`}
        />
      ) : null}
    </Card>
  );
}

/** The card while the salon's plan does not include the feature; otherwise the children, if any. */
export function LockNote({ feature, children }: { feature: LockedFeature; children?: ReactNode }) {
  return useLocked()(feature) ? <LockCard feature={feature} /> : <>{children}</>;
}

/** A way to add something new: hidden when the plan does not include it. */
export function Unlocked({ feature, children }: { feature: LockedFeature; children: ReactNode }) {
  return useLocked()(feature) ? null : <>{children}</>;
}

/** Pages of a feature: every one opens with the card on top while it is locked. */
export function LockArea({ feature, children }: { feature: LockedFeature; children: ReactNode }) {
  const locked = useLocked()(feature);
  return (
    <ScreenNoticeContext.Provider value={locked ? <LockCard feature={feature} /> : null}>
      {children}
    </ScreenNoticeContext.Provider>
  );
}

/** A page that only makes something new (a bill, a stock count): the card instead of the form. */
export function NeedsPlan({
  feature,
  title,
  children,
}: {
  feature: LockedFeature;
  title: string;
  children: ReactNode;
}) {
  const locked = useLocked()(feature);
  if (!locked) return <>{children}</>;
  return (
    <ScreenNoticeContext.Provider value={null}>
      <Screen header={<HeaderBand title={title} onBack />}>
        <LockCard feature={feature} />
      </Screen>
    </ScreenNoticeContext.Provider>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  row: { flexDirection: 'row', gap: spacing.md },
  flex: { flex: 1, gap: spacing.xs },
});
