import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, StyleSheet, View } from 'react-native';

import { waLink } from '@/features/landing/contact';
import {
  useSupportReply,
  useSupportThreadAdmin,
  useSupportWhatsApp,
  type SupportThreadRow,
} from '@/features/support/adminApi';
import { ChatView } from '@/features/support/ChatView';
import { fillReply, replyLine, STAGE_TONE } from '@/features/support/stage';
import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import { Button, FormError, QueryState, StatusPill, Text, useToast } from '@/ui';

import { SupportNotes } from './SupportNotes';
import { SupportSavedReplies } from './SupportSavedReplies';
import { SupportStatusActions } from './SupportStatusActions';
import { SupportTestMark } from './SupportTestMark';
import { supportWhatsAppMessage } from './supportWhatsApp';
import { CONSOLE_ZONE } from './zone';

/**
 * One conversation in the console: who wrote and from where, its status, the messages and the answer box, with the
 * reply tools of the owner's brief, Part E3: saved replies, Reply on WhatsApp (only to someone who said WhatsApp is
 * OK) and internal notes. Pending work of 28 Nov, Part 1: WhatsApp opens with a greeting in their language even before
 * an answer is typed, and the screen says why when it cannot be used (1.1); their 👍 / 👎 (1.3); Mark as test (1.4).
 */
export function SupportConversation({
  row,
  onDone,
}: {
  row: SupportThreadRow;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const dates = useDates();
  const toast = useToast();
  const thread = useSupportThreadAdmin(row.id);
  const reply = useSupportReply();
  const whatsapp = useSupportWhatsApp();
  const [draft, setDraft] = useState('');
  // The answer (if any) is kept first (marked WhatsApp, with the note, in Changes); only then does WhatsApp open,
  // with the greeting in their language and the answer.
  const sendOnWhatsApp = async (language: string) => {
    let phone: string;
    try {
      phone = await whatsapp.mutateAsync({ thread: row.id, body: draft });
    } catch {
      return; // shown below
    }
    const text = await supportWhatsAppMessage({ name: row.who, salon: row.salon, language }, draft);
    await Linking.openURL(waLink(phone, text));
    setDraft('');
    toast(t(draft.trim() ? 'console.support.whatsappKept' : 'console.support.whatsappOpened'));
  };
  return (
    <View style={styles.sheet}>
      <Text variant="small" color="textSecondary" selectable>
        {[
          row.salon ? `${row.salon} · ${row.salon_code}` : t('console.support.visitor'),
          row.role,
          row.email,
          row.context.device,
        ]
          .filter(Boolean)
          .join(' · ')}
      </Text>
      <View style={styles.status} testID="console-support-stage">
        <StatusPill tone={STAGE_TONE[row.stage]} label={t(`console.support.stage.${row.stage}`)} />
        {row.test ? <StatusPill status="archived" label={t('console.support.test.pill')} /> : null}
        {row.rating ? (
          <StatusPill
            tone={row.rating === 'up' ? 'success' : 'warning'}
            label={t(`console.support.rated.${row.rating}`)}
          />
        ) : null}
        <Text variant="small" color="textSecondary" testID="console-support-reply-time">
          {replyLine(t, row, (at) => dates.at(at, CONSOLE_ZONE, 'd MMM')).join(' · ')}
        </Text>
      </View>
      <QueryState query={thread}>
        {(th) => (
          <View style={styles.sheet}>
            <ChatView
              messages={th.messages}
              mine="support"
              other={row.who ?? row.email ?? t('console.support.someone')}
              sendLabel={t('console.support.send')}
              placeholder={t('console.support.answer')}
              zone={CONSOLE_ZONE}
              beforeComposer={
                <SupportSavedReplies
                  onPick={(body) => setDraft(fillReply(body, { name: row.who, salon: row.salon }))}
                />
              }
              draft={draft}
              onDraftChange={setDraft}
              onSend={(body, done) =>
                reply.mutate(
                  { thread: row.id, body },
                  {
                    onSuccess: () => {
                      done();
                      toast(t('console.support.sent'));
                    },
                  },
                )
              }
              onSendClose={(body, done) =>
                // As in SupportStatusActions: the closed conversation can leave the screen before a callback runs.
                void reply.mutateAsync({ thread: row.id, body, close: true }).then(
                  () => {
                    done();
                    toast(t('console.support.sentClosed'));
                  },
                  () => undefined, // shown below
                )
              }
              sendCloseLabel={t('console.support.replyClose')}
              sending={reply.isPending}
              error={reply.error}
              actions={
                th.whatsapp ? (
                  <View style={styles.whatsapp}>
                    <Button
                      label={t('console.support.replyWhatsApp')}
                      icon="messageCircle"
                      variant="secondary"
                      loading={whatsapp.isPending}
                      onPress={() => void sendOnWhatsApp(th.language)}
                      testID="console-support-whatsapp"
                    />
                    <Text variant="small" color="textSecondary">
                      {t('console.support.whatsappOk', { phone: th.whatsapp })}
                    </Text>
                    <FormError error={whatsapp.error} />
                  </View>
                ) : (
                  <Text variant="small" color="textSecondary" testID="console-support-no-whatsapp">
                    {t(
                      th.phone_no_ok
                        ? 'console.support.whatsappNoOk'
                        : 'console.support.whatsappNone',
                    )}
                  </Text>
                )
              }
              testID="console-support"
            />
            <SupportNotes thread={row.id} notes={th.notes} />
            <SupportTestMark thread={th} threadId={row.id} />
          </View>
        )}
      </QueryState>
      <SupportStatusActions row={row} onDone={onDone} />
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: { gap: spacing.lg },
  status: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  whatsapp: { gap: spacing.xs },
});
