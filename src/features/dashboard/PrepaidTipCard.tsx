import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { keys } from '@/features/live/useLiveSync';
import { useLocked } from '@/features/plan/locks';
import { can } from '@/lib/permissions';
import { supabase } from '@/lib/supabase';
import { spacing, useTheme } from '@/theme';
import { Button, Card, Icon, Text } from '@/ui';

import {
  dismissPrepaidTip,
  prepaidTipDismissed,
  showsPrepaidTip,
  type PrepaidSetUp,
} from './prepaidTip';

/** Packages and memberships ever made, and whether loyalty is on; under the prepaid key, so every save refreshes it. */
function usePrepaidSetUp(businessId: string, enabled: boolean) {
  return useQuery({
    enabled,
    queryKey: [...keys.prepaid(businessId), 'home-tip'],
    queryFn: async (): Promise<PrepaidSetUp> => {
      const [packages, memberships, loyalty] = await Promise.all([
        supabase
          .from('packages')
          .select('id', { count: 'exact', head: true })
          .eq('business_id', businessId),
        supabase
          .from('memberships')
          .select('id', { count: 'exact', head: true })
          .eq('business_id', businessId),
        supabase
          .from('loyalty_settings')
          .select('stamps_on, points_on')
          .eq('business_id', businessId)
          .maybeSingle(),
      ]);
      for (const r of [packages, memberships, loyalty]) if (r.error) throw r.error;
      return {
        packages: packages.count ?? 0,
        memberships: memberships.count ?? 0,
        stampsOn: loyalty.data?.stamps_on === true,
        pointsOn: loyalty.data?.points_on === true,
      };
    },
  });
}

/** Home's one-time card "New: Packages, Memberships And Loyalty" (Release 3.1 Part A); the rule is in prepaidTip.ts. */
export function PrepaidTipCard() {
  const { t } = useTranslation();
  const router = useRouter();
  const theme = useTheme();
  const { business, member, role } = useWorkspace();
  const locked = useLocked()('packages');
  const owner = can(role, 'managePrepaid') && !locked;
  // Decided when Home opens.
  const [dismissed, setDismissed] = useState(() => prepaidTipDismissed(member.id));
  const setUp = usePrepaidSetUp(business.id, owner && !dismissed);
  if (!showsPrepaidTip({ owner, setUp: setUp.data, dismissed })) return null;

  return (
    <Card variant="tinted" testID="home-prepaid-tip">
      <View style={styles.gap}>
        <View style={styles.row}>
          <View
            style={[
              styles.icon,
              { backgroundColor: theme.colors.surface, borderRadius: theme.radius.pill },
            ]}
          >
            <Icon name="package" size={20} color={theme.colors.primaryText} />
          </View>
          <View style={styles.flex}>
            <Text variant="h4">{t('home.prepaidTip.title')}</Text>
            <Text color="textSecondary">{t('home.prepaidTip.body')}</Text>
          </View>
        </View>
        <View style={styles.buttons}>
          <Button
            label={t('home.prepaidTip.setUp')}
            size="sm"
            icon="package"
            onPress={() => router.push('/settings/packages')}
            testID="home-prepaid-tip-set-up"
          />
          <Button
            label={t('home.setup.notNow')}
            size="sm"
            variant="ghost"
            onPress={() => {
              dismissPrepaidTip(member.id, Date.now());
              setDismissed(true);
            }}
            testID="home-prepaid-tip-not-now"
          />
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  gap: { gap: spacing.md },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  icon: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1, gap: spacing.xs },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
});
