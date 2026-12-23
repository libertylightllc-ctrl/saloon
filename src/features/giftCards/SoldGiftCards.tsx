/**
 * The gift cards a sale just sold, on its "Sale Saved" sheet: each code, and Send On WhatsApp with the card's page and
 * message (prepaid clarity, 23 Dec 2026). Staff send it themselves: the app never sends a code alone.
 */
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { spacing } from '@/theme';
import { Button, Text } from '@/ui';

import { useSaleGiftCards } from './api';
import { useSendGiftCard } from './GiftCardActions';

export function SoldGiftCards({ saleId, codes }: { saleId: string; codes: string[] }) {
  const { t } = useTranslation();
  const { business } = useWorkspace();
  const cards = useSaleGiftCards(business.id, codes.length ? saleId : null).data ?? [];
  const send = useSendGiftCard();
  return codes.map((code) => {
    const card = cards.find((c) => c.code === code);
    return (
      <View key={code} style={styles.card}>
        <Text variant="small" color="textSecondary" align="center">
          {card?.to ? t('giftCards.gift', { to: card.to }) : t('giftCard.sold')}
        </Text>
        <Text variant="h2" align="center" selectable tabular testID="gift-card-code-sold">
          {code}
        </Text>
        {card ? (
          <Button
            label={t('giftCards.sendCard')}
            icon="messageCircle"
            size="sm"
            variant="secondary"
            onPress={() => void send(card)}
            testID={`gift-card-send-${code}`}
          />
        ) : null}
      </View>
    );
  });
}

const styles = StyleSheet.create({ card: { alignItems: 'center', gap: spacing.xs } });
