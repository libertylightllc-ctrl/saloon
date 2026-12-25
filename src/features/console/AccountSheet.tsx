import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { showPhone } from '@/lib/phone';
import { spacing } from '@/theme';
import { Text } from '@/ui';

import type { Account } from './api';
import { signInName } from './signInName';
import { useConsoleTime } from './zone';

/** One account's details, opened from its card (owner's Console check, 26 Dec 2026). Reading only: nothing changes here. */
export function AccountSheet({ account: a }: { account: Account }) {
  const { t } = useTranslation();
  const time = useConsoleTime();
  const when = (iso: string | null) => (iso ? time.at(iso) : t('console.accounts.never'));
  const rows: [string, string | null][] = [
    ['name', a.deleted_at ? null : a.display_name],
    ['signIn', a.deleted_at ? null : signInName(a)],
    ['method', a.deleted_at ? null : a.provider.split(', ').map((p) => (p === 'email' ? t('auth.fields.email') : p.charAt(0).toUpperCase() + p.slice(1))).join(', ')],
    ['confirmed', a.deleted_at || !a.email ? null : t(a.confirmed ? 'help.yes' : 'help.no')],
    ['role', a.role ? t(`roles.${a.role}` as 'roles.owner') : null],
    ['salon', a.salon ?? t('console.accounts.noSalon')],
    ['phone', a.phone ? showPhone(a.phone, null) : null],
    ['whatsapp', a.phone && a.whatsapp_ok && a.whatsapp_ok_at ? time.day(a.whatsapp_ok_at) : null],
    ['joined', time.at(a.created_at)],
    ['lastSignIn', when(a.last_sign_in_at)],
    ['lastActive', when(a.last_active)],
    [
      'status',
      a.deleted_at
        ? t('console.accounts.deleted', { date: time.day(a.deleted_at) })
        : t(a.active === false ? 'console.accounts.inactive' : 'console.accounts.sheet.on'),
    ],
  ];
  return (
    <View style={styles.sheet} testID="console-account-sheet">
      {rows.map(([key, value]) =>
        value ? (
          <View key={key} style={styles.row} testID={`console-account-${key}`}>
            <Text variant="small" color="textSecondary">
              {t(`console.accounts.sheet.${key}` as 'console.accounts.sheet.name')}
            </Text>
            <Text selectable>{value}</Text>
          </View>
        ) : null,
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: { gap: spacing.md },
  row: { gap: spacing.xs },
});
