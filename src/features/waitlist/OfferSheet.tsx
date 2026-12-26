/** Offer A Time (Release 7): one of the times free now, sent from the salon's own WhatsApp. It is not held for them. */
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { bookingUrl } from '@/features/booking/api';
import { TimeGrid } from '@/features/booking/BookingPickers';
import { messageLanguage, salonName, whatsAppUrl } from '@/features/queue/bookingMessage';
import { copyMessage } from '@/features/queue/messageApi';
import { waNumber } from '@/features/sales/whatsappText';
import { dialCodeOf } from '@/lib/countries';
import { i18n, loadLanguage } from '@/lib/i18n';
import { spacing } from '@/theme';
import { BottomSheet, Button, FormError, QueryState, Text, useToast } from '@/ui';

import { useOfferTime, useWaitlistTimes, type Waiting } from './api';
import { offerText } from './offerText';

export function OfferSheet({ row, onClose }: { row: Waiting | null; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <BottomSheet open={row !== null} onClose={onClose} title={t('waitlist.offer')}>
      {row ? <Offer key={row.id} row={row} onDone={onClose} /> : null}
    </BottomSheet>
  );
}

function Offer({ row, onDone }: { row: Waiting; onDone: () => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const { business, branch } = useWorkspace();
  const times = useWaitlistTimes(branch.id, row.id);
  const offer = useOfferTime(branch.id);
  const [at, setAt] = useState<string | null>(null);
  const language = messageLanguage({ language: row.language, receipt_language: branch.receipt_language });
  // The customer's words, ready before the tap: browsers open WhatsApp only straight from it.
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let on = true;
    void loadLanguage(language).then(() => on && setReady(true));
    return () => {
      on = false;
    };
  }, [language]);
  const to = waNumber(row.phone, dialCodeOf(business.country_code));
  const online = (branch.settings as Record<string, unknown>).online_booking === true && branch.booking_slug;
  const text = (time: string) =>
    offerText(
      row,
      time,
      { name: salonName({ business_name: business.name, branch_name: branch.name }), timeZone: business.timezone, bookingLink: online ? bookingUrl(online) : null },
      i18n.getFixedT(language),
      language,
    );
  const save = (time: string) => offer.mutate({ id: row.id, at: time }, { onSuccess: onDone });

  return (
    <View style={styles.stack} testID="waitlist-offer">
      <Text color="textSecondary">{t('waitlist.offerHint', { name: row.customer_name })}</Text>
      <QueryState query={times} isEmpty={(l) => l.length === 0} empty={<Text color="textSecondary">{t('waitlist.gone')}</Text>}>
        {(l) => <TimeGrid slots={l} day={row.day} timeZone={business.timezone} value={at} onChange={setAt} />}
      </QueryState>
      <Button
        label={t('sale.sendWhatsApp')}
        icon="messageCircle"
        disabled={!at || !to || !ready}
        loading={offer.isPending}
        onPress={() => {
          void Linking.openURL(whatsAppUrl(to, text(at!)));
          save(at!);
        }}
        testID="waitlist-send"
      />
      <Button
        label={t('bookingMessage.copy')}
        icon="copy"
        variant="secondary"
        disabled={!at || !ready || offer.isPending}
        onPress={() => {
          void copyMessage(text(at!)).then((how) => how === 'copied' && toast(t('bookingMessage.copied')));
          save(at!);
        }}
        testID="waitlist-copy"
      />
      {to ? null : <Text variant="small" color="textSecondary">{t('bookingMessage.noPhone')}</Text>}
      <FormError error={offer.error} />
    </View>
  );
}

const styles = StyleSheet.create({ stack: { gap: spacing.lg } });
