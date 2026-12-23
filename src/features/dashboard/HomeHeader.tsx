import { formatInTimeZone } from 'date-fns-tz';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { brand } from '@/config/brand';
import { RefreshButton } from '@/features/app/RefreshButton';
import { useWorkspace } from '@/features/auth/session';
import { SalonLogo } from '@/features/branding/SalonLogo';
import { useNewPilotApplications } from '@/features/console/pilotApplications';
import { HelpButton } from '@/features/help/HelpButton';
import { useUnreadCount } from '@/features/notifications/api';
import { branchToday } from '@/lib/branchDay';
import { formatDayLabel } from '@/lib/dates';
import { can } from '@/lib/permissions';
import { spacing, useTheme } from '@/theme';
import { Button, IconButton, Text, useWide } from '@/ui';

export function partOfDay(timeZone: string, at = new Date()): 'morning' | 'afternoon' | 'evening' {
  const hour = Number(formatInTimeZone(at, timeZone, 'H'));
  return hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening';
}

/**
 * The bell with the unread count, plus, for platform owners, the pilot applications still New (owner's fix list A1;
 * the list shows them first); opens the notifications list.
 */
function Bell({ variant }: { variant: 'surface' | 'plain' }) {
  const { t } = useTranslation();
  const router = useRouter();
  const { member } = useWorkspace();
  const unread = useUnreadCount(member.id);
  const count = (unread.data ?? 0) + useNewPilotApplications();
  return (
    <IconButton
      icon="bell"
      variant={variant}
      accessibilityLabel={t('notifications.open', { count })}
      badge={count || undefined}
      onPress={() => router.push('/notifications')}
      testID="home-bell"
    />
  );
}

/** The salon's logo at the top of Home: a round profile picture (Arafath's logo brief, 16 Dec 2026; SalonLogo). */
function SalonMark({ size }: { size: number }) {
  return <SalonLogo size={size} testID="home-salon-mark" />;
}

/** The salon's mark + greeting inside the navy band ('profile'); a wordmark row on a light header ('wordmark'). */
export function HomeTop({ subline }: { subline: string }) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const router = useRouter();
  const wide = useWide();
  // A phone narrower than 360 px: the two buttons one above the other, so "Good Afternoon," keeps its line beside the
  // 64 px logo (16 Dec 2026).
  const narrow = useWindowDimensions().width < 360;
  const { member, business, branch, role } = useWorkspace();
  const greeting = t(`home.greeting.${partOfDay(business.timezone)}`, {
    name: member.display_name,
  });
  const place = `${branch.name} · ${formatDayLabel(branchToday(business.timezone), i18n.language)}`;

  // Tablets and computers: a dashboard title row; the walk-in button sits where the eye starts.
  if (wide) {
    return (
      <View style={styles.wide}>
        <View style={styles.flex}>
          <Text variant="display" numberOfLines={2} testID="home-greeting">
            {greeting}
          </Text>
          <Text color="textSecondary" numberOfLines={2}>
            {`${place} · ${subline}`}
          </Text>
        </View>
        <RefreshButton variant="surface" />
        <Bell variant="surface" />
        <HelpButton />
        {can(role, 'addToQueue') ? (
          <Button
            label={t('home.quick.walkIn')}
            icon="userPlus"
            size="md"
            onPress={() =>
              router.push({ pathname: '/appointment/new', params: { kind: 'walk_in' } })
            }
            testID="home-add-walk-in"
          />
        ) : null}
      </View>
    );
  }

  if (theme.variants.homeTop === 'profile') {
    return (
      <View style={styles.profile}>
        <SalonMark size={64} />
        <View style={styles.flex}>
          <Text variant="h4" color="onHeader" numberOfLines={2} testID="home-greeting">
            {greeting}
          </Text>
          <Text variant="small" color="onHeaderMuted" numberOfLines={2}>
            {place}
          </Text>
          <Text variant="small" color="onHeaderMuted" numberOfLines={2}>
            {subline}
          </Text>
        </View>
        <View style={narrow ? styles.stacked : styles.side} testID="home-top-buttons">
          <RefreshButton variant="surface" />
          <Bell variant="surface" />
          <HelpButton />
        </View>
      </View>
    );
  }
  return (
    <View style={styles.wordmarkBlock}>
      <View style={styles.wordmark}>
        <Text
          variant="h3"
          weight="bold"
          style={[styles.flex, { color: theme.colors.primary500 }]}
          numberOfLines={1}
        >
          {brand.appName.toLocaleUpperCase()}
        </Text>
        <RefreshButton variant="plain" />
        <Bell variant="plain" />
        <HelpButton />
        <SalonMark size={36} />
      </View>
      <Text variant="h3" testID="home-greeting">
        {greeting}
      </Text>
      <Text variant="small" color="textOnTint">
        {place}
      </Text>
      <Text variant="small" color="textOnTint">
        {subline}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wide: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1 },
  profile: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingTop: spacing.md },
  side: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  stacked: { gap: spacing.sm },
  wordmarkBlock: { gap: 2, paddingTop: spacing.md },
  wordmark: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
});
