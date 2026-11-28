import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { AdminSalon } from '@/features/plan/api';
import { spacing } from '@/theme';
import { Button, Card, FormError, PillTabs, Text, TextField, useToast } from '@/ui';

import { languageName } from './ownerMessage';
import { SalonPlanForm } from './SalonPlanForm';
import { useAnswerRequest } from './salonApi';

type Answer = 'activate' | 'offer' | 'decline';
const ANSWERS: readonly Answer[] = ['activate', 'offer', 'decline'];
const DAY = 24 * 60 * 60 * 1000;

/**
 * C4 (owner's brief, Part C): a waiting plan request — what was asked, how often, how long ago — and its three
 * answers: "Switch on plan" (record the payment), "Offer pilot / free time", "Decline" with a message. The owner is
 * told of each, in the app and by email (the server does it).
 */
export function PlanRequestCard({ salon, onDone, now: at }: { salon: AdminSalon; onDone: () => void; now?: number }) {
  const { t } = useTranslation();
  const [answer, setAnswer] = useState<Answer>('activate');
  // The time the card opened: the wait in whole days does not need to tick.
  const [now] = useState(() => at ?? Date.now());
  const first = salon.request_first_at ?? salon.requested_at;
  const days = first ? Math.max(Math.floor((now - Date.parse(first)) / DAY), 0) : 0;
  const waiting = [
    t('console.comingUp.waiting', { count: days }),
    ...(salon.request_times > 1 ? [t('console.comingUp.askedTimes', { n: salon.request_times })] : []),
  ].join(' · ');
  return (
    <Card variant="outlined">
      <View style={styles.body} testID="console-request">
        <Text variant="bodyStrong">{t('console.salons.request.title')}</Text>
        <Text testID="console-request-asked">{t('admin.requested', { count: salon.requested_months ?? 1, note: salon.request_note ?? '' }).trim()}</Text>
        <Text variant="small" color="textSecondary" testID="console-request-waiting">
          {waiting}
        </Text>
        <PillTabs<Answer>
          items={ANSWERS.map((a) => ({ key: a, label: t(`console.salons.request.${a}`) }))}
          value={answer}
          onChange={setAnswer}
          testID="console-answer"
        />
        {answer === 'activate' ? <SalonPlanForm salon={salon} onDone={onDone} /> : <AnswerForm salon={salon} answer={answer} onDone={onDone} />}
      </View>
    </Card>
  );
}

function AnswerForm({ salon, answer, onDone }: { salon: AdminSalon; answer: 'offer' | 'decline'; onDone: () => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const send = useAnswerRequest();
  const [pilot, setPilot] = useState(true);
  const [days, setDays] = useState('30');
  const [message, setMessage] = useState('');
  const dayCount = Number(days);
  const daysOk = Number.isInteger(dayCount) && dayCount >= 1 && dayCount <= 730;
  const ready = answer === 'decline' ? message.trim().length >= 3 : !pilot || daysOk;
  const submit = () =>
    send.mutate(
      answer === 'decline'
        ? { business: salon.business_id, answer, message }
        : { business: salon.business_id, answer, message, access: pilot ? { action: 'pilot', days: dayCount } : { action: 'extend' } },
      {
        onSuccess: () => {
          toast(t(answer === 'decline' ? 'console.salons.request.declined' : 'console.salons.request.offered'));
          onDone();
        },
      },
    );
  return (
    <View style={styles.body}>
      {answer === 'offer' ? (
        <>
          <PillTabs<'pilot' | 'free'>
            items={[
              { key: 'pilot', label: t('console.salons.request.pilot') },
              { key: 'free', label: t('console.salons.request.free') },
            ]}
            value={pilot ? 'pilot' : 'free'}
            onChange={(v) => setPilot(v === 'pilot')}
            testID="console-offer"
          />
          {pilot ? (
            <TextField label={t('console.salons.request.days')} value={days} onChangeText={setDays} keyboardType="number-pad" maxLength={3} testID="console-offer-days" />
          ) : null}
        </>
      ) : null}
      <TextField
        label={t(answer === 'decline' ? 'console.salons.request.why' : 'console.salons.request.message')}
        value={message}
        onChangeText={setMessage}
        multiline
        maxLength={500}
        testID="console-answer-message"
      />
      <Text variant="small" color="textSecondary">
        {t('console.salons.request.messageHint', { language: languageName(salon.language) })}
      </Text>
      <FormError error={send.error} />
      <Button
        label={t(answer === 'decline' ? 'console.salons.request.sendDecline' : pilot ? 'console.salons.request.sendPilot' : 'console.salons.request.sendFree')}
        variant={answer === 'decline' ? 'danger' : 'primary'}
        disabled={!ready}
        loading={send.isPending}
        onPress={submit}
        testID="console-answer-send"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.md },
});
