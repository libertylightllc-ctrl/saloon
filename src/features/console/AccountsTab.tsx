import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { showPhone } from '@/lib/phone';
import { spacing } from '@/theme';
import {
  BottomSheet,
  Button,
  Card,
  FormError,
  ListRow,
  PillTabs,
  QueryState,
  SearchBar,
  SectionHeader,
  StatusPill,
  Text,
  TextField,
  useToast,
} from '@/ui';

import { AccountSheet } from './AccountSheet';
import { useNoSalonAccounts } from './accountsApi';
import { useAccounts, useOverview, useSetPlatformOwner, useTestSalons, type Account } from './api';
import { NoSalonAccounts } from './NoSalonAccounts';
import { accountSplit } from './OverviewTab';
import { signInName } from './signInName';
import { useConsoleTime } from './zone';

/** Accounts drawn at a time: thousands of rows at once froze the page for half a minute. */
const PAGE = 50;

/** Platform owners (name or remove by email), then every sign-in account with its salon, role and last use; a card opens its details. */
export function AccountsTab() {
  const { t } = useTranslation();
  const toast = useToast();
  const accounts = useAccounts();
  const overview = useOverview();
  const tests = useTestSalons();
  const isTest = (a: Account) => !!a.business_id && !!tests.data?.has(a.business_id);
  const setOwner = useSetPlatformOwner();
  const [email, setEmail] = useState('');
  // Remove asks first, with the email (owner, 31 Dec 2026): a salon login can't be added again here.
  const [asking, setAsking] = useState<Account | null>(null);
  const [search, setSearch] = useState('');
  const [shown, setShown] = useState(PAGE);
  // C7: who signed up but has no salon, with a setup reminder and "Delete account".
  const [filter, setFilter] = useState<'all' | 'noSalon'>('all');
  const noSalon = useNoSalonAccounts();
  const q = search.trim().toLowerCase();
  const time = useConsoleTime();
  const [openId, setOpenId] = useState<string | null>(null);
  const when = (iso: string | null) => (iso ? time.at(iso) : t('console.accounts.never'));

  return (
    <QueryState query={accounts}>
      {(rows) => {
        const matches = rows.filter(
          (a) =>
            !q ||
            [a.email, a.username, a.display_name, a.salon].some((v) =>
              v?.toLowerCase().includes(q),
            ),
        );
        const opened = rows.find((a) => a.user_id === openId) ?? null;
        return (
          <View style={styles.body}>
            <SectionHeader title={t('console.owners.title')} />
            <Card variant="outlined" style={styles.card}>
              <Text variant="small" color="textSecondary">
                {t('console.owners.hint')}
              </Text>
              {rows
                .filter((a) => a.platform_owner)
                .map((a) => (
                  <View key={a.user_id} style={styles.row}>
                    <Text style={styles.flex} selectable>
                      {signInName(a)}
                    </Text>
                    <Button
                      label={t('console.owners.remove')}
                      variant="ghost"
                      size="sm"
                      onPress={() => {
                        setOwner.reset();
                        setAsking(a);
                      }}
                      testID={`console-owner-remove-${a.email}`}
                    />
                  </View>
                ))}
              <View style={styles.row}>
                <View style={styles.flex}>
                  <TextField
                    label={t('console.owners.email')}
                    value={email}
                    onChangeText={setEmail}
                    autoCapitalize="none"
                    keyboardType="email-address"
                    testID="console-owner-email"
                  />
                </View>
              </View>
              <FormError error={asking ? null : setOwner.error} />
              <Button
                label={t('console.owners.add')}
                icon="userPlus"
                size="md"
                disabled={!email.includes('@')}
                loading={setOwner.isPending}
                onPress={() =>
                  setOwner.mutate(
                    { email, on: true },
                    {
                      onSuccess: () => {
                        toast(t('console.owners.added'));
                        setEmail('');
                      },
                    },
                  )
                }
                testID="console-owner-add"
              />
            </Card>

            {/* The same count as the Overview's, each person once (owner's brief A3); the list has every login. */}
            <SectionHeader
              title={
                overview.data
                  ? t('console.accounts.title', { count: overview.data.accounts })
                  : t('console.accounts.heading')
              }
            />
            {overview.data ? (
              <Text variant="small" color="textSecondary" testID="console-accounts-split">
                {[
                  accountSplit(overview.data, t),
                  overview.data.accounts_test
                    ? t('console.accounts.testNote', { count: overview.data.accounts_test })
                    : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </Text>
            ) : null}
            <PillTabs<'all' | 'noSalon'>
              items={[
                { key: 'all', label: t('console.accounts.filter.all') },
                {
                  key: 'noSalon',
                  label: t('console.accounts.filter.noSalon'),
                  count: noSalon.data?.length,
                },
              ]}
              value={filter}
              onChange={setFilter}
              testID="console-accounts-filter"
            />
            {filter === 'noSalon' ? <NoSalonAccounts /> : null}
            {filter === 'noSalon' ? null : (
              <>
                <SearchBar
                  value={search}
                  onChangeText={(v) => {
                    setSearch(v);
                    setShown(PAGE);
                  }}
                  placeholder={t('console.accounts.search')}
                  testID="console-account-search"
                />
                {matches.slice(0, shown).map((a) => (
                  <ListRow
                    key={a.user_id}
                    testID={`console-account-${a.email ?? a.username ?? `deleted-${a.user_id.slice(0, 8)}`}`}
                    title={
                      a.deleted_at
                        ? t('console.accounts.deleted', {
                            date: time.day(a.deleted_at),
                          })
                        : signInName(a)
                    }
                    meta={[
                      [
                        a.display_name,
                        a.role ? t(`roles.${a.role}` as 'roles.owner') : null,
                        a.salon ?? t('console.accounts.noSalon'),
                      ]
                        .filter(Boolean)
                        .join(' · '),
                      t('console.accounts.line', {
                        created: time.day(a.created_at),
                        last: when(a.last_active),
                      }),
                      ...(a.phone
                        ? [
                            a.whatsapp_ok && a.whatsapp_ok_at
                              ? t('console.accounts.phoneOk', {
                                  phone: showPhone(a.phone, null),
                                  date: time.day(a.whatsapp_ok_at),
                                })
                              : t('console.accounts.phone', { phone: showPhone(a.phone, null) }),
                          ]
                        : []),
                    ]}
                    badges={
                      a.platform_owner ||
                      a.deleted_at ||
                      a.active === false ||
                      a.provider !== 'email' ||
                      !a.confirmed ||
                      isTest(a) ? (
                        <View style={styles.badges}>
                          {a.platform_owner ? (
                            <StatusPill tone="primary" label={t('console.owners.badge')} />
                          ) : null}
                          {isTest(a) ? (
                            <StatusPill tone="info" label={t('console.salons.test')} />
                          ) : null}
                          {a.deleted_at ? (
                            <StatusPill
                              status="cancelled"
                              label={t('console.accounts.deletedPill')}
                            />
                          ) : null}
                          {a.active === false && !a.deleted_at ? (
                            <StatusPill status="cancelled" label={t('console.accounts.inactive')} />
                          ) : null}
                          {a.provider !== 'email' && !a.deleted_at ? (
                            <StatusPill tone="neutral" label={a.provider} />
                          ) : null}
                          {!a.confirmed && !a.deleted_at ? (
                            <StatusPill tone="warning" label={t('console.accounts.unconfirmed')} />
                          ) : null}
                        </View>
                      ) : undefined
                    }
                    chevron
                    onPress={() => setOpenId(a.user_id)}
                  />
                ))}
                {matches.length > shown ? (
                  <View style={styles.more}>
                    <Text
                      variant="small"
                      color="textSecondary"
                      tabular
                      testID="console-accounts-showing"
                    >
                      {t('console.salons.showing', { shown, total: matches.length })}
                    </Text>
                    <Button
                      label={t('console.salons.showMore')}
                      variant="secondary"
                      size="md"
                      onPress={() => setShown((n) => n + PAGE)}
                      testID="console-accounts-more"
                    />
                  </View>
                ) : null}
              </>
            )}
            <BottomSheet
              open={asking !== null}
              onClose={() => setAsking(null)}
              title={t('console.owners.askTitle')}
            >
              {asking ? (
                <View style={styles.card} testID="console-owner-ask">
                  <Text selectable>{t('console.owners.askText', { email: signInName(asking) })}</Text>
                  <FormError error={setOwner.error} />
                  <Button
                    label={t('console.owners.askYes')}
                    variant="danger"
                    loading={setOwner.isPending}
                    onPress={() =>
                      setOwner.mutate(
                        { email: asking.email ?? '', on: false },
                        {
                          onSuccess: () => {
                            toast(t('console.owners.removed'));
                            setAsking(null);
                          },
                        },
                      )
                    }
                    testID="console-owner-remove-yes"
                  />
                  <Button
                    label={t('common.cancel')}
                    variant="ghost"
                    disabled={setOwner.isPending}
                    onPress={() => setAsking(null)}
                    testID="console-owner-remove-no"
                  />
                </View>
              ) : null}
            </BottomSheet>
            <BottomSheet
              open={opened !== null}
              onClose={() => setOpenId(null)}
              title={t('console.accounts.sheet.title')}
            >
              {opened ? <AccountSheet account={opened} /> : null}
            </BottomSheet>
          </View>
        );
      }}
    </QueryState>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.sm },
  card: { gap: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  more: { gap: spacing.sm, alignItems: 'center' },
});
