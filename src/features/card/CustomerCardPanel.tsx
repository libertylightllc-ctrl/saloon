/**
 * The customer's digital card on her page (Release 3.1, part H 29), for staff who may manage customers: Open Card,
 * Send Card On WhatsApp, New Card Link (the old link stops working) and the Printable Card (PDF).
 */
import { useQueryClient } from '@tanstack/react-query';
import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, StyleSheet, View } from 'react-native';

import { useSession } from '@/features/auth/session';
import { waNumber } from '@/features/sales/whatsappText';
import { receiptLogo } from '@/features/settings/logo';
import { brand } from '@/config/brand';
import { dialCodeOf } from '@/lib/countries';
import { sharePdf } from '@/lib/exportFile';
import { fontFamily, loadFonts } from '@/lib/fonts';
import { isRtlLanguage } from '@/lib/i18n';
import { can } from '@/lib/permissions';
import { spacing, useTheme } from '@/theme';
import { BottomSheet, Button, Card, FormError, Text } from '@/ui';

import { useCustomerCardLink, useNewCardLink, usePublicCard } from './api';
import { cardI18n, cardLanguage } from './CardLanguage';
import { CARD_PAGE, cardHtml } from './cardPdf';
import { cardLink, cardTitleKey } from './cardView';
import { isGone } from './types';

export function CustomerCardPanel({
  customerId,
  customerName,
  phone,
}: {
  customerId: string;
  customerName: string;
  phone: string | null;
}) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const router = useRouter();
  const client = useQueryClient();
  const { role, branch, business } = useSession();
  const allowed = !!branch && can(role, 'manageCustomers');
  const token = useCustomerCardLink(branch?.id ?? '', customerId, allowed);
  const card = usePublicCard(token.data ?? '');
  const renew = useNewCardLink(branch?.id ?? '', customerId);
  const [confirm, setConfirm] = useState(false);
  const [failed, setFailed] = useState<unknown>(null);
  if (!allowed || !token.data) return null;

  const link = cardLink(brand.website, token.data);
  const shown = card.data && !isGone(card.data) ? card.data : null;
  const lang = cardLanguage(shown?.language, i18n.language);

  const send = async () => {
    const words = await cardI18n(lang);
    const text = words.t('card.whatsapp', {
      name: customerName,
      salon: shown?.salon.name ?? business?.name ?? '',
      link,
    });
    // The link goes in bare (no direction marks around it), as the receipt's link does.
    const bare = text.replace(`\u2068${link}\u2069`, link);
    await Linking.openURL(
      `https://wa.me/${waNumber(phone, dialCodeOf(business?.country_code))}?text=${encodeURIComponent(bare)}`,
    );
  };

  const print = async () => {
    if (!shown) return;
    try {
      const [words] = await Promise.all([cardI18n(lang), loadFonts(lang)]);
      const logo = await receiptLogo(client, shown.salon.logo_path);
      const html = cardHtml(shown, link, {
        t: words.t,
        rtl: isRtlLanguage(lang),
        logo,
        look: {
          band: theme.colors.band,
          onBand: theme.colors.onBand,
          muted: theme.colors.onBandMuted,
          mark: theme.colors.navMark,
          font: fontFamily(lang),
        },
      });
      await sharePdf(html, t('card.print'), CARD_PAGE);
    } catch (e) {
      setFailed(e);
    }
  };

  return (
    <Card style={styles.card} testID="customer-card-panel">
      <Text weight="semibold">{shown ? t(cardTitleKey(shown)) : t('card.loyaltyCard')}</Text>
      <View style={styles.buttons}>
        <Button
          label={t('card.open')}
          icon="externalLink"
          variant="secondary"
          size="md"
          onPress={() => router.push(`/card/${token.data}?view=1` as Href)}
          testID="customer-card-open"
        />
        <Button
          label={t('card.send')}
          icon="messageCircle"
          variant="secondary"
          size="md"
          disabled={!phone}
          onPress={() => void send()}
          testID="customer-card-send"
        />
        <Button
          label={t('card.print')}
          icon="printer"
          variant="secondary"
          size="md"
          disabled={!shown}
          onPress={() => void print()}
          testID="customer-card-print"
        />
        <Button
          label={t('card.newLink')}
          icon="rotate"
          variant="ghost"
          size="md"
          onPress={() => setConfirm(true)}
          testID="customer-card-new-link"
        />
      </View>
      <FormError error={renew.error ?? failed} />
      <BottomSheet open={confirm} onClose={() => setConfirm(false)} title={t('card.newLink')}>
        <View style={styles.sheet} testID="customer-card-new-link-sheet">
          <Text>{t('card.newLinkConfirm')}</Text>
          <Button
            label={t('card.newLink')}
            variant="danger"
            loading={renew.isPending}
            onPress={() => renew.mutate(undefined, { onSuccess: () => setConfirm(false) })}
            testID="customer-card-new-link-confirm"
          />
        </View>
      </BottomSheet>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  sheet: { gap: spacing.md },
});
