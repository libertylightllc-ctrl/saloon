/**
 * On My Way, Arrived and Done for a home visit, wherever it is shown. After On My Way, a message for the customer is
 * ready to send on WhatsApp (only for logins that may see phone numbers). `sheet` goes on the page once.
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { messageLanguage, salonName, whatsAppUrl } from '@/features/queue/bookingMessage';
import { copyMessage } from '@/features/queue/messageApi';
import { waNumber } from '@/features/sales/whatsappText';
import { dialCodeOf } from '@/lib/countries';
import { errorCode } from '@/lib/errors';
import { i18n, loadLanguage } from '@/lib/i18n';
import { spacing } from '@/theme';
import { BottomSheet, Button, Card, Text, useToast } from '@/ui';

import { useVisitStep, type VisitStep } from './api';
import { onMyWayText } from './onMyWay';

export interface StepVisit {
  id: string;
  scheduled_at: string;
  customer_name: string | null;
  staff_name: string | null;
}

export function useVisitSteps() {
  const { t } = useTranslation();
  const toast = useToast();
  const { business, branch } = useWorkspace();
  const step = useVisitStep(branch.id);
  const [message, setMessage] = useState<{ name: string; to: string; text: string } | null>(null);

  /** `also`: other pets of the same visit the step counts for. */
  const run = (visit: StepVisit, next: VisitStep, also: string[] = []) => {
    if (step.isPending) return;
    const name = visit.customer_name ?? t('queue.guest');
    step.mutate(
      { id: visit.id, step: next, also },
      {
        onSuccess: async (r) => {
          toast(t(`homeVisits.steps.toast.${next}`, { name }));
          if (next !== 'on_my_way' || r.phone_hidden) return;
          const language = messageLanguage({
            language: r.language,
            receipt_language: branch.receipt_language,
          });
          await loadLanguage(language);
          setMessage({
            name,
            to: waNumber(r.phone, dialCodeOf(business.country_code)),
            text: onMyWayText(
              {
                customer: r.customer_name,
                staff: visit.staff_name,
                salon: salonName({ business_name: business.name, branch_name: branch.name }),
                scheduledAt: visit.scheduled_at,
                timeZone: business.timezone,
              },
              i18n.getFixedT(language),
              language,
            ),
          });
        },
        onError: (error) => toast(t(`errors.${errorCode(error)}`), 'error'),
      },
    );
  };

  const close = () => setMessage(null);
  const sheet = (
    <BottomSheet
      open={message !== null}
      onClose={close}
      title={message ? t('homeVisits.steps.tell', { name: message.name }) : undefined}
    >
      {message ? (
        <View style={styles.stack} testID="on-my-way">
          <Card variant="tinted">
            <Text testID="on-my-way-text">{message.text}</Text>
          </Card>
          <Button
            label={t('sale.sendWhatsApp')}
            icon="messageCircle"
            disabled={!message.to}
            onPress={() => {
              void Linking.openURL(whatsAppUrl(message.to, message.text));
              close();
            }}
            testID="on-my-way-whatsapp"
          />
          {message.to ? null : (
            <Text variant="small" color="textSecondary">
              {t('bookingMessage.noPhone')}
            </Text>
          )}
          <Button
            label={t('bookingMessage.copy')}
            icon="copy"
            variant="secondary"
            onPress={() =>
              void copyMessage(message.text).then((how) => {
                if (how === 'copied') toast(t('bookingMessage.copied'));
              })
            }
            testID="on-my-way-copy"
          />
          <Button
            label={t('common.done')}
            variant="ghost"
            onPress={close}
            testID="on-my-way-done"
          />
        </View>
      ) : null}
    </BottomSheet>
  );
  return { run, busyId: step.isPending ? (step.variables?.id ?? null) : null, sheet };
}

const styles = StyleSheet.create({ stack: { gap: spacing.md } });
