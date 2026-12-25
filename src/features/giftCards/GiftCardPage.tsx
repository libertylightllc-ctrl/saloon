/**
 * saloqo.com/gift/<token>: a gift card's page (prepaid clarity, 23 Dec 2026), open to whoever holds the link. The code,
 * what is left, who it is from and for, its message and last day, and the salon's phone. In the salon's language.
 */
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Image, StyleSheet, View } from 'react-native';

import { CardLanguage } from '@/features/card/CardLanguage';
import { logoUrl } from '@/features/settings/logo';
import { isCurrency } from '@/lib/currencies';
import { formatBusinessDate } from '@/lib/dates';
import { formatMoney } from '@/lib/money';
import { showPhone } from '@/lib/phone';
import { supabase } from '@/lib/supabase';
import { BrandLook, spacing, useTheme } from '@/theme';
import { EmptyState, HeaderBand, QueryState, Screen, StatusPill, Text } from '@/ui';

import {
  GIFT_TONE,
  giftCardOf,
  giftStateKey,
  type GiftCardAnswer,
  type PublicGiftCard,
} from './giftLink';

const TOKEN = /^[A-Za-z0-9_-]{24}$/;

export function GiftCardPage({ token }: { token: string }) {
  const { t } = useTranslation();
  const card = useQuery({
    queryKey: ['public-gift-card', token],
    queryFn: async (): Promise<GiftCardAnswer> => {
      if (!TOKEN.test(token)) return null;
      const { data, error } = await supabase.rpc('public_gift_card', { p_token: token });
      if (error) throw error;
      return (data as unknown as GiftCardAnswer) ?? null;
    },
    refetchOnWindowFocus: true,
    staleTime: 0,
  });
  return (
    <BrandLook>
      <QueryState query={card}>
        {(answer) => {
          const g = giftCardOf(answer);
          return g ? (
            <CardLanguage language={g.language}>
              <Page g={g} />
            </CardLanguage>
          ) : (
            <Screen header={<HeaderBand title={t('giftCards.page.title')} />}>
              <View testID="gift-card-gone">
                <EmptyState illustration="no-results" message={t('giftCards.page.gone')} />
              </View>
            </Screen>
          );
        }}
      </QueryState>
    </BrandLook>
  );
}

function Page({ g }: { g: PublicGiftCard }) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const date = (d: string) => formatBusinessDate(d, 'd MMM yyyy', i18n.language);
  const money = (minor: number) => formatMoney(minor, isCurrency(g.currency) ? g.currency : undefined);
  const usable = g.state === 'active';
  return (
    <Screen header={<HeaderBand title={t('giftCards.page.title')} subtitle={g.salon.name} />}>
      <View style={styles.body}>
        <View
          testID="gift-card-page"
          style={[styles.card, { backgroundColor: theme.colors.band, borderRadius: theme.radius.lg }]}
        >
          <View style={styles.top}>
            {g.salon.logo_path ? (
              <Image
                source={{ uri: logoUrl(g.salon.logo_path) }}
                style={styles.logo}
                accessibilityIgnoresInvertColors
              />
            ) : null}
            <View style={styles.flex}>
              <Text weight="semibold" color="onBand" numberOfLines={2}>
                {g.salon.name}
              </Text>
              {g.salon.branch_name ? (
                <Text variant="small" color="onBandMuted" numberOfLines={1}>
                  {g.salon.branch_name}
                </Text>
              ) : null}
            </View>
            <StatusPill tone={GIFT_TONE[g.state]} label={t(giftStateKey(g.state))} />
          </View>

          {g.to ? <Fact label={t('giftCards.page.to')} value={g.to} testID="gift-to" /> : null}
          {g.message ? (
            <Text color="onBand" testID="gift-message">
              {g.message}
            </Text>
          ) : null}
          {g.from ? <Fact label={t('giftCards.page.from')} value={g.from} testID="gift-from" /> : null}

          <View>
            <Text variant="small" color="onBandMuted">
              {t('giftCards.page.left')}
            </Text>
            <Text variant="display" color="onBand" tabular testID="gift-left">
              {money(g.left_minor)}
            </Text>
            {g.left_minor !== g.initial_minor ? (
              <Text variant="small" color="onBandMuted" tabular>
                {t('giftCards.page.of', { amount: money(g.initial_minor) })}
              </Text>
            ) : null}
          </View>

          {g.code ? (
            <View>
              <Text variant="small" color="onBandMuted">
                {t('giftCards.page.code')}
              </Text>
              <Text variant="h2" color="onBand" selectable tabular testID="gift-code">
                {g.code}
              </Text>
            </View>
          ) : null}

          <Text variant="small" color="onBandMuted">
            {[
              g.sold_on ? t('giftCards.soldOn', { date: date(g.sold_on) }) : null,
              g.expires_on
                ? t('prepaid.common.validUntil', { date: date(g.expires_on) })
                : t('prepaid.common.noExpiry'),
            ]
              .filter(Boolean)
              .join(' · ')}
          </Text>
        </View>

        {g.state === 'expired' && g.expires_on ? (
          <Text align="center">{t('giftCards.page.expiredNote', { date: date(g.expires_on) })}</Text>
        ) : null}
        {g.state === 'cancelled' ? (
          <Text align="center">{t('giftCards.page.cancelledNote')}</Text>
        ) : null}
        {usable ? <Text align="center">{t('giftCards.page.howTo')}</Text> : null}
        {g.salon.phone ? (
          <Text align="center" color="textSecondary" selectable tabular testID="gift-phone">
            {showPhone(g.salon.phone, null)}
          </Text>
        ) : null}
        {usable ? (
          <Text variant="small" align="center" color="textSecondary">
            {t('giftCards.page.private')}
          </Text>
        ) : null}
      </View>
    </Screen>
  );
}

function Fact({ label, value, testID }: { label: string; value: string; testID: string }) {
  return (
    <View testID={testID}>
      <Text variant="small" color="onBandMuted">
        {label}
      </Text>
      <Text weight="semibold" color="onBand">
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.lg },
  card: { padding: spacing.lg, gap: spacing.md, width: '100%', maxWidth: 420, alignSelf: 'center' },
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  logo: { width: 40, height: 40, borderRadius: 20 },
  flex: { flex: 1 },
});
