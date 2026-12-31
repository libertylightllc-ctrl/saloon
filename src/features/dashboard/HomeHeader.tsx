import { formatInTimeZone } from 'date-fns-tz';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { brand } from '@/config/brand';
import { RefreshButton } from '@/features/app/RefreshButton';
import { useWorkspace } from '@/features/auth/session';
import { SalonLogo } from '@/features/branding/SalonLogo';
import { useNewPilotApplications } from '@/features/console/pilotApplications';
import { HelpButton } from '@/features/help/HelpButton';
import { useUnread } from '@/features/notifications/api';
import { branchToday } from '@/lib/branchDay';
import { formatDayLabel } from '@/lib/dates';
import { can } from '@/lib/permissions';
import { spacing, useTheme } from '@/theme';
import { Button, IconButton, Text, useWide } from '@/ui';

import { greetingName } from './greeting';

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
  const unread = useUnread(member.id);
  const count = (unread.data ? unread.data.bookings + unread.data.other : 0) + useNewPilotApplications();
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

/** The salon's logo at the top of Home: a round profile picture (the owner's logo brief, 16 Dec 2026; SalonLogo). */
function SalonMark({ size }: { size: number }) {
  return <SalonLogo size={size} testID="home-salon-mark" />;
}

/** The salon's mark + greeting inside the navy band ('profile'); a wordmark row on a light header ('wordmark'). */
export function HomeTop({ subline, title }: { subline?: string; /** A new salon's "Welcome", instead of the greeting. */ title?: string }) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const router = useRouter();
  const wide = useWide();
  const { member, business, branch, role } = useWorkspace();
  const greeting = t(`home.greeting.${partOfDay(business.timezone)}`, {
    name: greetingName(member.display_name),
  });
  const place = `${branch.name} · ${formatDayLabel(branchToday(business.timezone), i18n.language)}`;

  // Tablets and computers: a dashboard title row; the walk-in button sits where the eye starts.
  if (wide) {
    return (
      <View style={styles.wide}>
        <View style={styles.flex}>
          <Text variant="display" testID="home-greeting">
            {title ?? greeting}
          </Text>
          <Text color="textSecondary">
            {[place, subline].filter(Boolean).join(' · ')}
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
        <View style={styles.profileTop}>
          <SalonMark size={64} />
          <View style={styles.side} testID="home-top-buttons">
            <RefreshButton variant="surface" />
            <Bell variant="surface" />
            <HelpButton />
          </View>
        </View>
        {/* The greeting has the whole width to itself. */}
        <Text variant="title" color="onHeader" numberOfLines={2} accessibilityRole="header" testID="home-greeting">
          {title ?? greeting}
        </Text>
        <Text variant="small" color="onHeaderMuted">
          {place}
        </Text>
        {subline ? (
          <Text variant="small" color="onHeaderMuted">
            {subline}
          </Text>
        ) : null}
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
  profile: { gap: spacing.sm, paddingTop: spacing.md },
  profileTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  side: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  wordmarkBlock: { gap: 2, paddingTop: spacing.md },
  wordmark: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
});
