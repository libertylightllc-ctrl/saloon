import { useQuery } from '@tanstack/react-query';
import * as Crypto from 'expo-crypto';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, StyleSheet, View } from 'react-native';

import { brand } from '@/config/brand';
import { copyText } from '@/lib/copyText';
import { isRtlLanguage } from '@/lib/i18n';
import { spacing } from '@/theme';
import { BottomSheet, Button, Card, FormError, QueryState, Text, TextField, useToast } from '@/ui';

import { languageName, ownerMessage, whatsappUrl, type ContactTarget, type OwnerMessage } from './ownerMessage';
import { useOwnerMails, useSendOwnerMail } from './ownerMessagesApi';
import { useLogContact } from './overviewApi';
import { TypoNote } from './TypoNote';

/** Who every email to a salon owner comes from: the team, never a person (owner, 29 Dec 2026). */
const FROM = { name: `Team ${brand.appName}`, email: brand.supportEmail };

/**
 * "Message owner" (owner's brief B6, C3): the note in the owner's language, to read and change. Since 29 Dec 2026 an email goes from
 * the Console itself, asked about once more first; Copy is the spare. Opening WhatsApp or copying is first saved in Changes and in
 * the salon's history; if that fails, nothing opens.
 */
export function MessageOwnerSheet({ salon, onClose }: { salon: ContactTarget | null; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <BottomSheet open={salon !== null} onClose={onClose} title={t('console.comingUp.messageTitle')}>
      {salon ? <MessageOwner salon={salon} onSent={onClose} /> : null}
    </BottomSheet>
  );
}

/** The note with its Send Email, Copy and WhatsApp buttons: in the sheet above, and on a salon's card in Salons (C3). */
export function MessageOwner({ salon: s, onSent }: { salon: ContactTarget; onSent: () => void }) {
  const { t } = useTranslation();
  const message = useQuery({
    queryKey: ['owner-message', s.business_id, s.ending?.status, s.ending?.ends_on, s.owner_name, s.language],
    queryFn: () => ownerMessage(s),
    staleTime: Infinity,
  });
  if (!s.whatsapp && !s.email) {
    return (
      <Text variant="small" color="textSecondary" testID="console-message-none">
        {t('console.comingUp.noContact')}
      </Text>
    );
  }
  return <QueryState query={message}>{(m) => <Letter salon={s} start={m} onSent={onSent} />}</QueryState>;
}

function Letter({ salon: s, start, onSent }: { salon: ContactTarget; start: OwnerMessage; onSent: () => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const log = useLogContact();
  const mails = useOwnerMails(s.business_id);
  const send = useSendOwnerMail();
  const [subject, setSubject] = useState(start.subject);
  const [body, setBody] = useState(start.text);
  // Made when the question is asked, and kept until the email is taken: a second try never sends twice.
  const [asking, setAsking] = useState<string | null>(null);
  // In the owner's language, whatever the console's: Arabic and Urdu read right to left.
  const side = isRtlLanguage(start.language) ? styles.rtl : styles.ltr;
  // The address now; the list's own until it is loaded.
  const to = mails.data ? mails.data.to : s.email;
  const ready = subject.trim().length > 0 && body.trim().length > 0;

  const logged = async (channel: 'whatsapp' | 'email', then: () => Promise<void>) => {
    try {
      await log.mutateAsync(s.ending ? { business: s.business_id, channel } : { business: s.business_id, channel, about: 'general' });
    } catch {
      return; // shown below
    }
    await then();
    onSent();
  };
  const sendIt = () =>
    asking &&
    to &&
    send.mutate(
      { id: asking, business: s.business_id, to, subject, body },
      {
        onSuccess: () => {
          setAsking(null);
          toast(t('console.mail.sent'));
          onSent();
        },
      },
    );

  if (asking && to) {
    return (
      <Card variant="outlined" style={styles.body} testID="console-mail-sure">
        <Text variant="h4">{t('console.mail.sure')}</Text>
        <Line label={t('console.mail.to')} value={to} testID="console-mail-sure-to" />
        <Line label={t('console.mail.subject')} value={subject} />
        <TypoNote email={to} />
        <FormError error={send.error} testID="console-mail-error" />
        <View style={styles.actions}>
          <Button label={t('console.mail.yes')} icon="mail" loading={send.isPending} onPress={sendIt} testID="console-mail-yes" />
          <Button label={t('console.mail.back')} variant="ghost" disabled={send.isPending} onPress={() => setAsking(null)} testID="console-mail-back" />
        </View>
      </Card>
    );
  }
  return (
    <View style={styles.body} testID="console-message-sheet">
      <Text color="textSecondary">{t('console.comingUp.messageTo', { salon: s.name, language: languageName(start.language) })}</Text>
      {to ? (
        <>
          <Line label={t('console.mail.from')} value={`${FROM.name} <${FROM.email}>`} testID="console-mail-from" />
          <Line label={t('console.mail.to')} value={[s.owner_name, to].filter(Boolean).join(' · ')} testID="console-mail-to" />
          <TypoNote email={to} />
          {mails.data && !mails.data.marketing_ok ? (
            <Card variant="tinted" testID="console-mail-no-marketing">
              <Text variant="small">{t('console.mail.noMarketing')}</Text>
            </Card>
          ) : null}
          <TextField label={t('console.mail.subject')} value={subject} onChangeText={setSubject} maxLength={150} style={side} testID="console-mail-subject" />
        </>
      ) : null}
      <TextField label={t('console.mail.text')} value={body} onChangeText={setBody} maxLength={5000} multiline style={[side, styles.letter]} testID="console-message-text" />
      <FormError error={log.error ?? mails.error} />
      <View style={styles.actions}>
        {to ? (
          <Button
            label={t('console.mail.send')}
            icon="mail"
            disabled={!ready || !mails.data || mails.data.left === 0}
            onPress={() => {
              send.reset();
              setAsking(Crypto.randomUUID());
            }}
            testID="console-message-email"
          />
        ) : null}
        {s.whatsapp ? (
          <Button
            label={t('console.comingUp.openWhatsapp')}
            icon="messageCircle"
            variant={to ? 'outline' : 'primary'}
            disabled={!body.trim()}
            loading={log.isPending}
            onPress={() =>
              void logged('whatsapp', async () => {
                await Linking.openURL(whatsappUrl(s.whatsapp!, body));
                toast(t('console.comingUp.logged'));
              })
            }
            testID="console-message-whatsapp"
          />
        ) : null}
        {to ? (
          <Button
            label={t('console.mail.copy')}
            icon="clipboard"
            variant="outline"
            disabled={!ready}
            loading={log.isPending}
            onPress={() =>
              void logged('email', async () => {
                await copyText(body);
                toast(t('console.mail.copied', { from: FROM.email }));
              })
            }
            testID="console-message-copy"
          />
        ) : null}
      </View>
      {to && mails.data ? (
        <Text variant="small" color="textSecondary" testID="console-mail-left">
          {mails.data.left === 0 ? t('errors.owner_messages_full') : t('console.mail.left', { n: mails.data.left })}
        </Text>
      ) : null}
      <Text variant="small" color="textSecondary">
        {[to ? `${t('console.mail.copyHint', { from: FROM.email })} ${t('console.mail.log')}` : null, s.whatsapp ? t('console.comingUp.whatsappOk') : t('console.comingUp.noWhatsapp')].filter(Boolean).join(' ')}
      </Text>
    </View>
  );
}

function Line({ label, value, testID }: { label: string; value: string; testID?: string }) {
  return (
    <View style={styles.line} testID={testID}>
      <Text variant="small" color="textSecondary">
        {label}
      </Text>
      <Text selectable>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.md },
  line: { gap: spacing.xs },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  letter: { minHeight: 220, paddingVertical: spacing.md, textAlignVertical: 'top' },
  rtl: { writingDirection: 'rtl', textAlign: 'right' },
  ltr: { writingDirection: 'ltr', textAlign: 'left' },
});
