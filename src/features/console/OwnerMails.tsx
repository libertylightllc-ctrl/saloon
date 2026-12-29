import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { spacing } from '@/theme';
import { Button, ListRow, StatusPill, Text } from '@/ui';

import { useOwnerMails, type MailState } from './ownerMessagesApi';
import { useConsoleTime } from './zone';

const TONE = {
  waiting: 'neutral',
  handed: 'info',
  delayed: 'warning',
  delivered: 'success',
  spam: 'error',
  bounced: 'error',
  failed: 'error',
} as const satisfies Record<MailState, string>;

/** The emails written to this salon's owner in the Console, newest first, and what became of each ("sent" is not "arrived"). */
export function OwnerMails({ business }: { business: string }) {
  const { t } = useTranslation();
  const time = useConsoleTime();
  const mails = useOwnerMails(business).data?.messages ?? [];
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  if (!mails.length) return null;
  return (
    <View style={styles.list} testID="console-mails">
      <Text variant="bodyStrong">{t('console.mail.history')}</Text>
      {(all ? mails : mails.slice(0, 3)).map((m) => (
        <ListRow
          key={m.id}
          testID={`console-mail-${m.state}`}
          title={m.subject}
          meta={[
            `${time.at(m.created_at)} · ${m.to}`,
            ...(m.state === 'handed' || m.state === 'delayed' || m.state === 'delivered' ? [t(`console.mail.note.${m.state}`)] : []),
            ...(m.reason && (m.state === 'bounced' || m.state === 'failed') ? [m.reason] : []),
            ...(open === m.id ? [m.body] : []),
          ]}
          badges={<StatusPill tone={TONE[m.state]} label={t(`console.mail.state.${m.state}`)} />}
          chevron
          onPress={() => setOpen(open === m.id ? null : m.id)}
        />
      ))}
      {mails.length > 3 && !all ? <Button label={t('console.comingUp.showAll', { n: mails.length })} variant="ghost" size="sm" onPress={() => setAll(true)} testID="console-mails-all" /> : null}
    </View>
  );
}

const styles = StyleSheet.create({ list: { gap: spacing.sm } });
