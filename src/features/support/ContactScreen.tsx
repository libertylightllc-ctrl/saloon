import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { brand } from '@/config/brand';
import { useSiteCompany } from '@/features/company/api';
import { addressLine, operatorLine } from '@/features/company/text';
import { SiteFooter } from '@/features/landing/SiteFooter';
import { usePageMeta } from '@/lib/pageMeta';
import { spacing } from '@/theme';
import { HeaderBand, Screen, SectionHeader, Text, TextField } from '@/ui';

import { guestToken, useGuestSend, useGuestThread } from './api';
import { ChatView } from './ChatView';
import { CommonQuestions } from './CommonQuestions';
import { useGuestFaq } from './faqAudience';

/**
 * Contact us without signing in (the website, and the sign-in screen for anyone who cannot get in). The conversation
 * stays on this device: coming back here shows the answers.
 */
export function ContactScreen() {
  const { t, i18n } = useTranslation();
  const company = useSiteCompany().data;
  const who = [operatorLine(company, t, i18n.language), addressLine(company, t, i18n.language)].filter(Boolean);
  usePageMeta(t('meta.contact.title'), t('meta.contact.description'));
  const [token, setToken] = useState<string | null>(null);
  useEffect(() => {
    void guestToken().then(setToken);
  }, []);
  const thread = useGuestThread(token);
  const send = useGuestSend(token);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [draft, setDraft] = useState('');
  const audience = useGuestFaq();
  const messages = thread.data?.messages ?? [];
  const started = messages.length > 0;
  return (
    <Screen header={<HeaderBand title={t('support.contactTitle')} onBack />} pageEnd={<SiteFooter />}>
      <View style={styles.body}>
        <Text color="textSecondary">{t('support.contactIntro')}</Text>
        {!started ? (
          <>
            <TextField
              label={t('support.name')}
              value={name}
              onChangeText={setName}
              maxLength={80}
              testID="contact-name"
            />
            <TextField
              label={t('support.email')}
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              keyboardType="email-address"
              maxLength={200}
              testID="contact-email"
            />
          </>
        ) : null}
        <ChatView
          messages={messages}
          mine="user"
          other={t('support.team')}
          sendLabel={started ? undefined : t('support.contactSend')}
          onSend={(body, done) =>
            send.mutate({ body, ...(started ? {} : { name, email }) }, { onSuccess: done })
          }
          sending={send.isPending || token === null}
          error={send.error}
          beforeComposer={<CommonQuestions query={draft} browse={!started} audience={audience} />}
          onDraftChange={setDraft}
          testID="contact"
        />
        {/* Email as well (needed by the payment provider's checks, 2026-10-18), once a real address is set. */}
        {!brand.supportEmail.endsWith('@example.com') ? (
          <Text color="textSecondary" selectable testID="contact-by-email">
            {t('support.preferEmail', { email: brand.supportEmail })}
          </Text>
        ) : null}
        <Text variant="small" color="textSecondary">
          {t('support.attachedGuest')}
        </Text>
        {who.length ? (
          <View style={styles.who} testID="contact-who">
            <SectionHeader title={t('support.who')} />
            {who.map((line) => (
              <Text key={line} color="textSecondary" selectable>
                {line}
              </Text>
            ))}
          </View>
        ) : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.lg },
  who: { gap: spacing.sm },
});
