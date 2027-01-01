import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { supabase } from '@/lib/supabase';
import { spacing, type Tone } from '@/theme';
import { Button, Card, QueryState, StatusPill, Text } from '@/ui';

import { useConsoleTime } from './zone';

const SHOWN = 5;

export interface OwnerEmailRow {
  id: string;
  kind:
    | 'free_ending'
    | 'plan_ending'
    | 'plan_activated'
    | 'plan_offer'
    | 'plan_declined'
    | 'setup_reminder'
    | 'account_delete_warning'
    | 'payment_failed'
    | 'billing_notice'
    | 'salon_delete'
    | 'salon_retention';
  salon: string | null;
  code: string | null;
  days: number | null;
  created_at: string;
  sent_at: string | null;
  tries: number;
  why: string | null;
  status: 'sent' | 'waiting' | 'trying' | 'not_sent' | 'not_needed';
  reason: 'too_late' | 'unclear' | 'no_address' | 'changed' | 'switched_off' | null;
}

const TONE: Record<OwnerEmailRow['status'], Tone> = { sent: 'success', waiting: 'neutral', trying: 'warning', not_sent: 'error', not_needed: 'neutral' };

function useOwnerEmails() {
  return useQuery({
    queryKey: ['platform', 'owner-emails'],
    queryFn: async (): Promise<OwnerEmailRow[]> => {
      const { data, error } = await supabase.rpc('admin_owner_emails');
      if (error) throw error;
      return (data ?? []) as unknown as OwnerEmailRow[];
    },
  });
}

/** Emails to owners and what became of them (owner, 2 Jan 2027): the salon and the kind, never the address. */
export function OwnerEmails() {
  const { t } = useTranslation();
  const query = useOwnerEmails();
  const [all, setAll] = useState(false);
  return (
    <Card variant="outlined" style={styles.card} testID="console-owner-emails">
      <View>
        <Text variant="h4">{t('console.ownerEmails.title')}</Text>
        <Text variant="small" color="textSecondary">
          {t('console.ownerEmails.note')}
        </Text>
      </View>
      <QueryState query={query}>
        {(rows) => (
          <>
            {rows.length === 0 ? <Text color="textSecondary">{t('console.ownerEmails.none')}</Text> : null}
            {(all ? rows : rows.slice(0, SHOWN)).map((r) => (
              <Row key={r.id} r={r} />
            ))}
            {rows.length > SHOWN && !all ? (
              <Button label={t('console.ownerEmails.showAll', { n: rows.length })} variant="ghost" size="sm" onPress={() => setAll(true)} testID="console-owner-emails-all" />
            ) : null}
          </>
        )}
      </QueryState>
    </Card>
  );
}

function Row({ r }: { r: OwnerEmailRow }) {
  const { t } = useTranslation();
  const time = useConsoleTime();
  const ending = r.kind === 'free_ending' || r.kind === 'plan_ending';
  return (
    <View style={styles.line} testID={`console-owner-email-${r.status}`}>
      <View style={styles.head}>
        <Text variant="bodyStrong" style={styles.title}>
          {[r.salon ?? t('console.ownerEmails.noSalon'), r.code].filter(Boolean).join(' · ')}
        </Text>
        <StatusPill tone={TONE[r.status]} label={t(`console.ownerEmails.status.${r.status}`)} />
      </View>
      <Text variant="small" color="textSecondary">
        {[t(`console.ownerEmails.kinds.${r.kind}`), ending && r.days ? t('console.ownerEmails.days', { n: r.days }) : null].filter(Boolean).join(' · ')}
      </Text>
      <Text variant="small" color="textSecondary">
        {[r.sent_at ? t('console.ownerEmails.sentAt', { when: time.at(r.sent_at) }) : time.at(r.created_at), r.tries > 1 || (r.tries === 1 && !r.sent_at) ? t('console.ownerEmails.tries', { n: r.tries }) : null]
          .filter(Boolean)
          .join(' · ')}
      </Text>
      {r.reason ? <Text variant="small">{t(`console.ownerEmails.reason.${r.reason}`)}</Text> : null}
      {r.why && !r.sent_at && r.reason !== 'changed' && r.reason !== 'switched_off' ? (
        <Text variant="small" color="textSecondary">
          {r.why}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  line: { gap: 2 },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  title: { flex: 1 },
});
