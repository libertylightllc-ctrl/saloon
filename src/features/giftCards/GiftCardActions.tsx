/**
 * What staff can do with one gift card (prepaid clarity, 23 Dec 2026): send its page on WhatsApp, open it, give it a new
 * code and link (owner, manager), move or remove its end date (owner), and cancel a balance brought in (owner). The database decides and logs.
 */
import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { cardI18n, cardLanguage } from '@/features/card/CardLanguage';
import { CancelBalance } from '@/features/prepaid/CancelBalance';
import { ReasonField } from '@/features/prepaid/member/stepParts';
import { waNumber } from '@/features/sales/whatsappText';
import { brand } from '@/config/brand';
import { dialCodeOf } from '@/lib/countries';
import { shiftBusinessDate, type BusinessDate } from '@/lib/dates';
import { formatMoney } from '@/lib/money';
import { can } from '@/lib/permissions';
import { spacing } from '@/theme';
import { BottomSheet, Button, DateField, FormError, Text, useToast } from '@/ui';

import { useExtendGiftCard, useNewGiftCode } from './api';
import { giftLink, giftMessage } from './giftLink';
import type { GiftCard } from './list';

export function GiftCardActions({ card }: { card: GiftCard }) {
  const { t } = useTranslation();
  const router = useRouter();
  const { role } = useWorkspace();
  const send = useSendGiftCard();
  const [step, setStep] = useState<'code' | 'extend' | 'cancel' | null>(null);
  const left = card.balance_minor > 0 && !card.cancelled;
  return (
    <View style={styles.actions}>
      {left ? (
        <Button
          label={t('sale.sendWhatsApp')}
          icon="messageCircle"
          size="sm"
          variant="secondary"
          onPress={() => void send(card)}
          testID={`gift-card-send-${card.code}`}
        />
      ) : null}
      <Button
        label={t('giftCards.open')}
        icon="externalLink"
        size="sm"
        variant="ghost"
        onPress={() => router.push(`/gift/${card.token}` as Href)}
        testID={`gift-card-open-${card.code}`}
      />
      {left && can(role, 'manageGiftCards') ? (
        <Button
          label={t('giftCards.newCode')}
          icon="rotate"
          size="sm"
          variant="ghost"
          onPress={() => setStep('code')}
          testID={`gift-card-new-code-${card.code}`}
        />
      ) : null}
      {left && card.expires_on && can(role, 'managePrepaid') ? (
        <Button
          label={t('prepaid.packages.newEndDate')}
          size="sm"
          variant="ghost"
          onPress={() => setStep('extend')}
          testID={`gift-card-extend-${card.code}`}
        />
      ) : null}
      {left && card.imported && can(role, 'managePrepaid') ? (
        <Button
          label={t('openingBalance.cancel')}
          size="sm"
          variant="ghost"
          onPress={() => setStep('cancel')}
          testID={`gift-card-cancel-${card.code}`}
        />
      ) : null}
      <BottomSheet
        open={step === 'cancel'}
        onClose={() => setStep(null)}
        title={t('openingBalance.cancel')}
      >
        {step === 'cancel' ? (
          <CancelBalance title={card.code} balance={{ gift_card_id: card.id }} left={card.balance_minor} onDone={() => setStep(null)} />
        ) : null}
      </BottomSheet>
      <BottomSheet
        open={step === 'code'}
        onClose={() => setStep(null)}
        title={t('giftCards.newCode')}
      >
        {step === 'code' ? <NewCode card={card} onDone={() => setStep(null)} /> : null}
      </BottomSheet>
      <BottomSheet
        open={step === 'extend'}
        onClose={() => setStep(null)}
        title={t('prepaid.packages.newEndDate')}
      >
        {step === 'extend' ? <Extend card={card} onDone={() => setStep(null)} /> : null}
      </BottomSheet>
    </View>
  );
}

/**
 * Opens WhatsApp with the card's message. For someone else (their name is on it) WhatsApp asks whom to send it to: the
 * salon keeps no phone for them. Otherwise to the buyer, in the buyer's language when the salon knows it.
 */
export function useSendGiftCard() {
  const { i18n } = useTranslation();
  const { business, branch } = useWorkspace();
  return async (
    card: Pick<GiftCard, 'token' | 'from' | 'to' | 'message' | 'initial_minor' | 'customer'>,
  ) => {
    const own = card.to ? null : card.customer;
    const { t } = await cardI18n(
      cardLanguage(own?.language, cardLanguage(branch.receipt_language, i18n.language)),
    );
    const text = giftMessage(
      t,
      {
        salon: business.name,
        amount: formatMoney(card.initial_minor),
        from: card.from,
        to: card.to,
        message: card.message,
      },
      giftLink(brand.website, card.token),
    );
    const to = own?.phone ? waNumber(own.phone, dialCodeOf(business.country_code)) : '';
    await Linking.openURL(`https://wa.me/${to}?text=${encodeURIComponent(text)}`);
  };
}

function NewCode({ card, onDone }: { card: GiftCard; onDone: () => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const { business } = useWorkspace();
  const renew = useNewGiftCode(business.id);
  const [reason, setReason] = useState('');
  return (
    <View style={styles.form}>
      <Text>{t('giftCards.newCodeHint')}</Text>
      <ReasonField value={reason} onChange={setReason} />
      <FormError error={renew.error} />
      <Button
        label={t('giftCards.newCode')}
        variant="danger"
        disabled={reason.trim().length < 3}
        loading={renew.isPending}
        onPress={() =>
          renew.mutate(
            { id: card.id, reason: reason.trim() },
            {
              onSuccess: (code) => {
                toast(t('giftCards.newCodeDone', { code }));
                onDone();
              },
            },
          )
        }
        testID="gift-card-new-code-confirm"
      />
    </View>
  );
}

function Extend({ card, onDone }: { card: GiftCard; onDone: () => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const { business } = useWorkspace();
  const extend = useExtendGiftCard(business.id);
  const [reason, setReason] = useState('');
  const [date, setDate] = useState<BusinessDate | ''>((card.expires_on ?? '') as BusinessDate | '');
  const ok = reason.trim().length >= 3;
  const save = (until: string | null) =>
    extend.mutate(
      { id: card.id, until, reason: reason.trim() },
      {
        onSuccess: () => {
          toast(t('compliance.saved'));
          onDone();
        },
      },
    );
  return (
    <View style={styles.form}>
      <Text variant="bodyStrong">{card.code}</Text>
      <DateField
        label={t('prepaid.packages.newEndDate')}
        value={date}
        min={card.expires_on ? shiftBusinessDate(card.expires_on as BusinessDate, 1) : undefined}
        onChange={setDate}
        testID="gift-card-end-date"
      />
      <ReasonField value={reason} onChange={setReason} />
      <FormError error={extend.error} />
      <Button
        label={t('common.save')}
        disabled={!ok || !date || date === card.expires_on}
        loading={extend.isPending}
        onPress={() => save(date)}
        testID="gift-card-extend-save"
      />
      <Button
        label={t('giftCards.removeEnd')}
        variant="ghost"
        disabled={!ok || extend.isPending}
        onPress={() => save(null)}
        testID="gift-card-remove-end"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  form: { gap: spacing.md },
});
