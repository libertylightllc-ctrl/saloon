import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, View } from 'react-native';

import { DeleteAccountSheet } from '@/features/account/DeleteAccountSheet';
import { useRefreshApp } from '@/features/app/RefreshButton';
import { CompanyLine } from '@/features/company/CompanyLine';
import { PinSheet, SwitchUserSheet } from '@/features/auth/QuickSwitchSheets';
import { useHasPin } from '@/features/auth/quickSwitch';
import { useSession, useWorkspace } from '@/features/auth/session';
import { SalonLogo } from '@/features/branding/SalonLogo';
import { moreGroups, useBusinessRows, useNavBadges } from '@/features/nav/navItems';
import { LanguageSheet } from '@/features/settings/LanguageSheet';
import { useSupportUnread } from '@/features/support/api';
import { LANGUAGES } from '@/lib/i18n';
import { spacing, useTheme } from '@/theme';
import { Card, HeaderBand, Icon, MenuGroup, MenuRow, Screen, Text } from '@/ui';

export function MoreScreen() {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const { signOut } = useSession();
  const theme = useTheme();
  const { refresh } = useRefreshApp();
  const { member, business, branch, role } = useWorkspace();
  const [language, setLanguage] = useState(false);
  const [pinOpen, setPinOpen] = useState(false);
  const [switchOpen, setSwitchOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const hasPin = useHasPin(business.id);
  const unread = useSupportUnread();
  const [signingOut, setSigningOut] = useState(false);
  const { business: businessRows, customersLoyalty } = moreGroups(useBusinessRows());
  const badges = useNavBadges();

  return (
    <>
      <Screen insetBottom={false} header={<HeaderBand title={t('more.title')} />}>
        <View style={styles.body}>
          {/* The profile card opens the person's own profile: name, phone, sign-in and password. */}
          <Card style={styles.profile} onPress={() => router.push('/profile')} accessibilityLabel={t('profile.open')} testID="more-profile">
            <SalonLogo size={72} badge={member.display_name} testID="more-salon-logo" />
            <View style={styles.flex}>
              <Text variant="h4" testID="more-name">
                {member.display_name}
              </Text>
              <Text variant="small" color="textSecondary">
                {`${t(`roles.${role}`)} · ${branch.name}`}
              </Text>
              {role === 'owner' ? (
                <Text variant="small" color="primaryText" testID="more-salon-code">
                  {t('more.salonCode', { code: business.code })}
                </Text>
              ) : null}
            </View>
            <Icon name="chevronRight" size={20} color={theme.colors.textSecondary} />
          </Card>
          {/* Business, then Customers & Loyalty (Release 3.1 Part A): packages, memberships, loyalty and gift cards. */}
          {[
            { key: 'business', title: t('more.business'), rows: businessRows },
            { key: 'customersLoyalty', title: t('more.customersLoyalty', { context: branch.mode }), rows: customersLoyalty },
          ].map((group) =>
            group.rows.length ? (
              <MenuGroup key={group.key} title={group.title}>
                {group.rows.map((row, i) => (
                  <MenuRow
                    key={row.key}
                    icon={row.icon}
                    index={i}
                    label={row.label}
                    last={i === group.rows.length - 1}
                    badge={badges[row.key]}
                    value={row.locked ? t('plan.names.advanced') : undefined}
                    onPress={() => router.push(row.href)}
                    testID={`more-${row.key}`}
                  />
                ))}
              </MenuGroup>
            ) : null,
          )}
          <MenuGroup title={t('more.app')}>
            <MenuRow
              icon="languages"
              index={0}
              label={t('language.title')}
              value={LANGUAGES.find((l) => l.code === i18n.language)?.nativeName}
              onPress={() => setLanguage(true)}
              testID="more-language"
            />
            <MenuRow icon="rotate" index={1} label={t('app.refresh')} onPress={refresh} testID="more-refresh" />
            {/* Website notifications and the Home Screen guide (Web Push brief, 16 Dec 2026); the phone apps have their own. */}
            {Platform.OS === 'web' ? (
              <>
                <MenuRow icon="bell" index={2} label={t('webPush.title')} onPress={() => router.push('/notification-settings')} testID="more-notifications" />
                <MenuRow icon="smartphone" index={3} label={t('addToPhone.title')} onPress={() => router.push('/add-to-phone')} testID="more-add-to-phone" />
              </>
            ) : null}
            <MenuRow icon="keyRound" index={2} label={t('more.rows.pin')} onPress={() => setPinOpen(true)} testID="more-pin" />
            {hasPin.data ? (
              <MenuRow icon="repeat" index={3} label={t('more.rows.switch')} onPress={() => setSwitchOpen(true)} testID="more-switch" />
            ) : null}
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
          <MenuGroup title={t('more.account')}>
            <MenuRow
              icon="messageCircle"
              index={3}
              label={t('support.title')}
              value={unread.data ? t('support.newCount', { count: unread.data }) : undefined}
              onPress={() => router.push('/support')}
              testID="more-support"
            />
            <MenuRow icon="shield" index={0} label={t('legal.privacy.title')} onPress={() => router.push('/privacy')} testID="more-privacy" />
            <MenuRow icon="fileText" index={1} last={role !== 'owner'} label={t('legal.terms.title')} onPress={() => router.push('/terms')} testID="more-terms" />
            {/* Only the owner deletes an account; staff logins are the owner's to remove (Staff → the person). */}
            {role === 'owner' ? (
              <MenuRow
                icon="trash"
                danger
                last
                label={t('account.delete.row')}
                onPress={() => setDeleteOpen(true)}
                testID="more-delete-account"
              />
            ) : null}
          </MenuGroup>
          {/* "Saloqo by <legal name>" (still-open brief, Part 1.2). */}
          <CompanyLine testID="more-company" />
        </View>
      </Screen>
      <LanguageSheet open={language} onClose={() => setLanguage(false)} />
      <PinSheet open={pinOpen} onClose={() => setPinOpen(false)} />
      <SwitchUserSheet open={switchOpen} onClose={() => setSwitchOpen(false)} />
      {role === 'owner' ? <DeleteAccountSheet open={deleteOpen} onClose={() => setDeleteOpen(false)} /> : null}
    </>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.xl },
  profile: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1, gap: 2 },
});
