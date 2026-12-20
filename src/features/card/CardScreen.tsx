/**
 * saloqo.com/card/<token>: the customer's digital card (Release 3.1, H 29). Free: a private link with a long random
 * code, like receipt links, and a QR. Always up to date, in the salon's language. Staff of the salon who scan the QR
 * while signed in go straight to her profile.
 */
import { useRouter, type Href } from 'expo-router';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, View } from 'react-native';

import { useSession } from '@/features/auth/session';
import { brand } from '@/config/brand';
import { BrandLook, spacing, useTheme } from '@/theme';
import { EmptyState, HeaderBand, QueryState, Screen, Text } from '@/ui';

import { useCardCustomer, usePublicCard } from './api';
import { CardLanguage } from './CardLanguage';
import { cardLink, cardTitleKey } from './cardView';
import { MemberCard } from './MemberCard';
import { QrImage } from './QrImage';
import { isGone, type PublicCard } from './types';

export function CardScreen({ token, staffView = false }: { token: string; staffView?: boolean }) {
  const { t } = useTranslation();
  const router = useRouter();
  const { session } = useSession();
  const card = usePublicCard(token);
  const staff = useCardCustomer(token, !!session && !staffView);
  useAddToHomeScreen();

  useEffect(() => {
    if (staff.data) router.replace(`/customers/${staff.data}` as Href);
  }, [staff.data, router]);

  return (
    <BrandLook>
      <QueryState query={card}>
        {(c) =>
          c && !isGone(c) ? (
            <CardLanguage language={c.language}>
              <CardPage card={c} token={token} />
            </CardLanguage>
          ) : (
            <Screen header={<HeaderBand title={t('card.loyaltyCard')} />}>
              <View testID="member-card-gone">
                <EmptyState illustration="no-results" message={t('card.gone')} />
              </View>
            </Screen>
          )
        }
      </QueryState>
    </BrandLook>
  );
}

function CardPage({ card, token }: { card: PublicCard; token: string }) {
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <Screen header={<HeaderBand title={t(cardTitleKey(card))} subtitle={card.salon.name} />}>
      <View style={styles.body}>
        <MemberCard card={card} />
        {/* The QR is the card's own link: the salon's staff scan it to open her profile. */}
        <View
          style={[
            styles.qr,
            { backgroundColor: theme.colors.surface, borderRadius: theme.radius.lg },
          ]}
        >
          <QrImage text={cardLink(brand.website, token)} size={168} testID="member-card-qr" />
        </View>
        {Platform.OS === 'web' ? (
          <Text variant="small" color="textSecondary" align="center" testID="member-card-home-hint">
            {t('card.addToHome')}
          </Text>
        ) : null}
      </View>
    </Screen>
  );
}

/**
 * Web: the app's install manifest starts at saloqo.com, so "Add To Home Screen" would open the sign-in page. On the
 * card page the manifest link is taken away, and the phone keeps a shortcut to this card instead.
 */
function useAddToHomeScreen() {
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const link = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
    if (!link) return;
    const parent = link.parentNode;
    const next = link.nextSibling;
    link.remove();
    return () => {
      parent?.insertBefore(link, next);
    };
  }, []);
}

const styles = StyleSheet.create({
  body: { gap: spacing.lg, alignItems: 'stretch' },
  qr: { alignSelf: 'center', padding: spacing.md },
});
