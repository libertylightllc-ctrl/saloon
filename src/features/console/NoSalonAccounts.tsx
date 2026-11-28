import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { spacing } from '@/theme';
import {
  Button,
  Card,
  EmptyState,
  FormError,
  QueryState,
  SearchBar,
  StatusPill,
  Text,
  TextField,
  useToast,
} from '@/ui';

import {
  DELETE_WAIT_DAYS,
  useNoSalonAccounts,
  useNoSalonAction,
  type NoSalonAccount,
} from './accountsApi';
import { languageName } from './ownerMessage';
import { useConsoleTime } from './zone';

const DAY = 24 * 60 * 60 * 1000;
/** Drawn 50 at a time, newest first, as the rest of Accounts. */
const PAGE = 50;

/**
 * Console → Accounts → No salon (owner's brief C7): who signed up but never set up a salon, with "Send setup reminder"
 * (in their language) and "Delete account" (a warning email first, and the account goes 30 days after it unless they
 * sign in or set up a salon). A deletion asked for can be called off.
 */
export function NoSalonAccounts({ now: at }: { now?: number }) {
  const { t } = useTranslation();
  const accounts = useNoSalonAccounts();
  const [now] = useState(() => at ?? Date.now());
  const [search, setSearch] = useState('');
  const [shown, setShown] = useState(PAGE);
  const q = search.trim().toLowerCase();
  return (
    <QueryState
      query={accounts}
      isEmpty={(rows) => rows.length === 0}
      empty={<EmptyState illustration="no-results" message={t('console.noSalon.empty')} />}
    >
      {(rows) => {
        const matches = rows.filter(
          (a) => !q || [a.email, a.name].some((v) => v?.toLowerCase().includes(q)),
        );
        return (
          <View style={styles.list}>
            <Text variant="small" color="textSecondary">
              {t('console.noSalon.hint', { days: DELETE_WAIT_DAYS })}
            </Text>
            <SearchBar
              value={search}
              onChangeText={(v) => {
                setSearch(v);
                setShown(PAGE);
              }}
              placeholder={t('console.accounts.search')}
              testID="console-nosalon-search"
            />
            {matches.slice(0, shown).map((a) => (
              <NoSalonCard key={a.user_id} account={a} now={now} />
            ))}
            {matches.length > shown ? (
              <View style={styles.more}>
                <Text variant="small" color="textSecondary" tabular>
                  {t('console.salons.showing', { shown, total: matches.length })}
                </Text>
                <Button
                  label={t('console.salons.showMore')}
                  variant="secondary"
                  size="md"
                  onPress={() => setShown((s) => s + PAGE)}
                  testID="console-nosalon-more"
                />
              </View>
            ) : null}
          </View>
        );
      }}
    </QueryState>
  );
}

function NoSalonCard({ account: a, now }: { account: NoSalonAccount; now: number }) {
  const { t } = useTranslation();
  const toast = useToast();
  const time = useConsoleTime();
  const act = useNoSalonAction();
  const [deleting, setDeleting] = useState(false);
  const [reason, setReason] = useState('');
  const days = Math.max(Math.floor((now - Date.parse(a.created_at)) / DAY), 0);
  const canDelete = !a.platform_owner && !a.delete_on;
  const id = a.email;
  return (
    <Card variant="outlined" style={styles.card} testID={`console-nosalon-${id}`}>
      <Text variant="bodyStrong" selectable>
        {a.name ? `${a.name} · ${a.email}` : a.email}
      </Text>
      <Text variant="small" color="textSecondary">
        {[
          t('console.noSalon.joined', { date: time.mine(a.created_at), count: days }),
          a.last_sign_in_at
            ? t('console.noSalon.lastIn', { date: time.mine(a.last_sign_in_at) })
            : t('console.accounts.never'),
          languageName(a.language),
        ].join(' · ')}
      </Text>
      {a.reminded_at ? (
        <Text variant="small" color="textSecondary" testID={`console-nosalon-reminded-${id}`}>
          {t('console.noSalon.reminded', { date: time.mine(a.reminded_at), count: a.reminders })}
        </Text>
      ) : null}
      {a.delete_on ? (
        <View style={styles.row} testID={`console-nosalon-deleting-${id}`}>
          <StatusPill
            status="cancelled"
            label={t('console.noSalon.deleteOn', { date: time.mine(a.delete_on) })}
          />
          <Text variant="small" color="textSecondary">
            {t('console.noSalon.unless')}
          </Text>
        </View>
      ) : null}
      <FormError error={act.error} />
      <View style={styles.row}>
        <Button
          label={t('console.noSalon.remind')}
          icon="mail"
          variant="secondary"
          size="sm"
          loading={act.isPending && act.variables?.action === 'remind'}
          onPress={() =>
            act.mutate(
              { action: 'remind', user: a.user_id },
              { onSuccess: () => toast(t('console.noSalon.reminderSent')) },
            )
          }
          testID={`console-nosalon-remind-${id}`}
        />
        {a.delete_on ? (
          <Button
            label={t('console.noSalon.keep')}
            variant="ghost"
            size="sm"
            onPress={() =>
              act.mutate(
                { action: 'keep', user: a.user_id },
                { onSuccess: () => toast(t('console.noSalon.kept')) },
              )
            }
            testID={`console-nosalon-keep-${id}`}
          />
        ) : canDelete ? (
          <Button
            label={t('console.noSalon.delete')}
            variant="ghost"
            size="sm"
            onPress={() => setDeleting((v) => !v)}
            testID={`console-nosalon-delete-${id}`}
          />
        ) : null}
      </View>
      {deleting && canDelete ? (
        <View style={styles.card}>
          <Text variant="small" color="textSecondary">
            {t('console.noSalon.deleteHint', { language: languageName(a.language), days: DELETE_WAIT_DAYS })}
          </Text>
          <TextField
            label={t('console.salons.closeReason')}
            value={reason}
            onChangeText={setReason}
            maxLength={200}
            testID={`console-nosalon-reason-${id}`}
          />
          <Button
            label={t('console.noSalon.deleteSend', { days: DELETE_WAIT_DAYS })}
            icon="trash"
            variant="danger"
            size="md"
            disabled={reason.trim().length < 3}
            loading={act.isPending && act.variables?.action === 'delete'}
            onPress={() =>
              act.mutate(
                { action: 'delete', user: a.user_id, reason },
                {
                  onSuccess: () => {
                    toast(t('console.noSalon.deleteAsked', { days: DELETE_WAIT_DAYS }));
                    setDeleting(false);
                    setReason('');
                  },
                },
              )
            }
            testID={`console-nosalon-delete-send-${id}`}
          />
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.sm },
  more: { gap: spacing.sm, alignItems: 'center' },
  card: { gap: spacing.sm },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
});
