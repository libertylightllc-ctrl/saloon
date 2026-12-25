import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { deviceTimeZone } from '@/features/setup/CountryStep';
import { useDates } from '@/lib/useDates';
import { spacing, useTheme } from '@/theme';
import { Button, FormError, Text, TextField } from '@/ui';

import type { SupportMessage } from './api';
import { answerParts } from './answerText';

/**
 * A support conversation: the messages (the writer's on one side, the other side's on the other) and a box to write
 * the next one. `mine`: which author is "me" here — the person asking, or support in the console; `other`: what the
 * other side is called. Times show in this device's time zone.
 */
export function ChatView({
  messages,
  mine,
  other,
  onSend,
  sending,
  error,
  sendLabel,
  placeholder,
  zone: givenZone,
  beforeComposer,
  draft,
  onDraftChange,
  actions,
  onSendClose,
  sendCloseLabel,
  afterMessage,
  testID = 'chat',
}: {
  messages: SupportMessage[];
  mine: SupportMessage['author'];
  other: string;
  onSend: (body: string, done: () => void) => void;
  sending: boolean;
  error: unknown;
  sendLabel?: string;
  /** What the empty message box says; else the owner's "What happened, or what do you need?". */
  placeholder?: string;
  /** The clock the messages' times are read on; else this device's. */
  zone?: string;
  /** Shown just above the message box (the common questions that match what is being typed). */
  beforeComposer?: ReactNode;
  /** The message box's text, when the screen fills it in too (the console's saved replies); else kept here. */
  draft?: string;
  onDraftChange?: (text: string) => void;
  /** More ways to send what is written, under the send button (the console's Reply on WhatsApp). */
  actions?: ReactNode;
  /** A second send button beside Send that also closes the conversation (the console's Reply And Close). */
  onSendClose?: (body: string, done: () => void) => void;
  sendCloseLabel?: string;
  /** Shown under a message (the help assistant's Open The Article and "Did this help?"). */
  afterMessage?: (message: SupportMessage) => ReactNode;
  testID?: string;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const dates = useDates();
  const [kept, setKept] = useState('');
  const body = draft ?? kept;
  const setBody = (text: string) => {
    if (draft === undefined) setKept(text);
    onDraftChange?.(text);
  };
  const { colors } = theme;
  const zone = givenZone ?? deviceTimeZone() ?? 'UTC';
  return (
    <View style={styles.chat}>
      {messages.map((m) => {
        // In the console the assistant writes on support's side; its messages always say they are the AI's.
        const own = m.author === mine || (mine === 'support' && m.author === 'assistant');
        return (
          <View key={m.id} style={[styles.row, own ? styles.own : styles.theirs]}>
            <View
              style={[
                styles.bubble,
                {
                  backgroundColor: own ? colors.primary50 : colors.surface,
                  borderColor: colors.divider,
                  borderRadius: theme.radius.md,
                },
              ]}
              testID={`${testID}-message-${m.author}`}
            >
              <Text variant="small" color="textSecondary">
                {m.author === 'assistant'
                  ? t(
                      m.layer === 'saved' || m.layer === 'article' || m.layer === 'not_yet'
                        ? 'support.helpAnswer'
                        : 'support.assistant',
                    )
                  : own
                    ? t('support.you')
                    : other}{' '}
                · {dates.at(m.created_at, zone, 'd MMM · HH:mm')}
                {m.channel === 'whatsapp' ? ` · ${t('support.onWhatsApp')}` : ''}
              </Text>
              <Text selectable>
                {m.author === 'assistant'
                  ? answerParts(m.body).map((p, i) =>
                      p.bold ? (
                        <Text key={i} weight="semibold">
                          {p.text}
                        </Text>
                      ) : (
                        p.text
                      ),
                    )
                  : m.body}
              </Text>
              {afterMessage?.(m)}
            </View>
          </View>
        );
      })}
      {beforeComposer}
      <TextField
        label={t('support.message')}
        placeholder={placeholder ?? t('support.placeholder')}
        value={body}
        onChangeText={setBody}
        multiline
        maxLength={2000}
        testID={`${testID}-input`}
      />
      <FormError error={error} />
      <View style={styles.sendRow}>
        <View style={styles.sendButton}>
          <Button
            label={sendLabel ?? t('support.send')}
            icon="send"
            disabled={!body.trim()}
            loading={sending}
            onPress={() => onSend(body, () => setBody(''))}
            testID={`${testID}-send`}
          />
        </View>
        {onSendClose ? (
          <View style={styles.sendButton}>
            <Button
              label={sendCloseLabel ?? t('support.send')}
              icon="circleCheck"
              variant="secondary"
              disabled={!body.trim() || sending}
              onPress={() => onSendClose(body, () => setBody(''))}
              testID={`${testID}-send-close`}
            />
          </View>
        ) : null}
      </View>
      {actions}
    </View>
  );
}

const styles = StyleSheet.create({
  chat: { gap: spacing.md },
  sendRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  sendButton: { flexGrow: 1, flexBasis: 140 },
  row: { flexDirection: 'row' },
  own: { justifyContent: 'flex-end' },
  theirs: { justifyContent: 'flex-start' },
  bubble: { maxWidth: '85%', padding: spacing.md, gap: spacing.xs, borderWidth: 1 },
});
