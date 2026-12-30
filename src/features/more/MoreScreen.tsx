import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, View } from 'react-native';

import { SwitchUserSheet } from '@/features/auth/QuickSwitchSheets';
import { useHasPin } from '@/features/auth/quickSwitch';
import { useSession, useWorkspace } from '@/features/auth/session';
import { CompanyLine } from '@/features/company/CompanyLine';
import { moreGroups, useBusinessRows, useNavBadges } from '@/features/nav/navItems';
import { useSupportUnread } from '@/features/support/api';
import { findByWords } from '@/lib/findByWords';
import { spacing } from '@/theme';
import { HeaderBand, MenuGroup, MenuRow, Screen, SearchBar, Text, type IconName } from '@/ui';

import { MoreTile } from './MoreTile';

/**
 * More (redesign, step 3): every page as a tile in four groups, then Settings and Your Account, which open their own
 * pages. Sign Out and Switch User stay here: a shared counter phone needs them quickly (owner, 29 Dec 2026).
 */
export function MoreScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { signOut } = useSession();
  const { member, business, branch, role } = useWorkspace();
  const [find, setFind] = useState('');
  const [switchOpen, setSwitchOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const hasPin = useHasPin(business.id);
  const unread = useSupportUnread();
  const badges = useNavBadges();
  const all = moreGroups(useBusinessRows());
  // The Settings page is the owner's. Anyone else who has a row of it (a Console login of another type) keeps it as a tile.
  const groups = role === 'owner' ? all : { ...all, salon: [...all.salon, ...all.settings], settings: [] };
  const settingsBadge = groups.settings.map((r) => badges[r.key]).find(Boolean);

  // What Your Account holds, so that "Find A Page" finds it too.
  const account: { key: string; icon: IconName; label: string; href: Href }[] = [
    { key: 'profile', icon: 'user', label: t('profile.title'), href: '/profile' },
    { key: 'language', icon: 'languages', label: t('language.title'), href: '/account' },
    { key: 'refresh', icon: 'rotate', label: t('app.refresh'), href: '/account' },
    ...(Platform.OS === 'web'
      ? ([
          { key: 'notifications', icon: 'bell', label: t('webPush.title'), href: '/notification-settings' },
          { key: 'add-to-phone', icon: 'smartphone', label: t('addToPhone.title'), href: '/add-to-phone' },
        ] as const)
      : []),
    { key: 'pin', icon: 'keyRound', label: t('more.rows.pin'), href: '/account' },
    { key: 'support', icon: 'messageCircle', label: t('support.title'), href: '/support' },
    { key: 'privacy', icon: 'shield', label: t('legal.privacy.title'), href: '/privacy' },
    { key: 'terms', icon: 'fileText', label: t('legal.terms.title'), href: '/terms' },
    ...(role === 'owner' ? ([{ key: 'delete-account', icon: 'trash', label: t('account.delete.row'), href: '/account' }] as const) : []),
  ];
  const found = findByWords(find, [...groups.money, ...groups.team, ...groups.salon, ...groups.customers, ...groups.settings, ...account], (r) => r.label);

  return (
    <>
      <Screen
        insetBottom={false}
        header={
          <HeaderBand title={t('more.title')}>
            <SearchBar value={find} onChangeText={setFind} placeholder={t('more.find')} testID="more-find" />
          </HeaderBand>
        }
      >
        <View style={styles.body}>
          {found ? (
            found.length === 0 ? (
              <Text color="textSecondary" testID="more-find-none">
                {t('more.findNone')}
              </Text>
            ) : (
              <View style={styles.tiles} testID="more-found">
                {found.map((row) => (
                  <MoreTile key={row.key} row={row} badge={badges[row.key]} onPress={() => router.push(row.href)} />
                ))}
              </View>
            )
          ) : (
            (
              [
                { key: 'money', title: t('nav.money'), rows: groups.money },
                { key: 'team', title: t('more.team'), rows: groups.team },
                { key: 'salon', title: t('more.salon'), rows: groups.salon },
                { key: 'customers', title: t(branch.mode === 'pets' ? 'pets.parents' : 'tabs.customers'), rows: groups.customers },
              ] as const
            ).map((group) =>
              group.rows.length ? (
                <View key={group.key} style={styles.group} testID={`more-group-${group.key}`}>
                  <Text variant="h4" weight="bold" accessibilityRole="header">
                    {group.title}
                  </Text>
                  <View style={styles.tiles}>
                    {group.rows.map((row) => (
                      <MoreTile key={row.key} row={row} badge={badges[row.key]} onPress={() => router.push(row.href)} />
                    ))}
                  </View>
                </View>
              ) : null,
            )
          )}
          <MenuGroup>
            {groups.settings.length ? (
              <MenuRow icon="settings" index={0} label={t('more.rows.settings')} badge={settingsBadge} onPress={() => router.push('/settings')} testID="more-settings" />
            ) : null}
            <MenuRow
              icon="user"
              index={1}
              label={t('more.yourAccount')}
              value={unread.data ? t('support.newCount', { count: unread.data }) : undefined}
              onPress={() => router.push('/account')}
              testID="more-account"
            />
            {hasPin.data ? <MenuRow icon="repeat" index={2} label={t('more.rows.switch')} onPress={() => setSwitchOpen(true)} testID="more-switch" /> : null}
            <MenuRow
              icon="logOut"
              danger
              last
              label={t('more.signOut')}
              onPress={() => {
                if (signingOut) return;
                setSigningOut(true);
                void signOut().finally(() => setSigningOut(false));
              }}
              testID="sign-out"
            />
          </MenuGroup>
          <View style={styles.foot}>
          <Text variant="small" color="textSecondary" align="center" testID="more-signed-in">
            <Text variant="small" color="textSecondary" weight="semibold" testID="more-name">
              {member.display_name}
            </Text>
            {` · ${t(`roles.${role}`)} · ${branch.name}`}
          </Text>
          {role === 'owner' ? (
            <Text variant="small" color="primaryText" align="center" testID="more-salon-code">
              {t('more.salonCode', { code: business.code })}
            </Text>
          ) : null}
          {/* "Saloqo by <legal name>" (still-open brief, Part 1.2). */}
          <CompanyLine testID="more-company" />
          </View>
        </View>
      </Screen>
      <SwitchUserSheet open={switchOpen} onClose={() => setSwitchOpen(false)} />
    </>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.xl },
  foot: { gap: 2 },
  group: { gap: spacing.sm },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
