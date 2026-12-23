/**
 * Gift Cards Bought (owner, 23 Dec 2026): cards this customer bought for someone else, by the name on the card. That
 * money is the other person's, so it is not part of the customer's own Gift Card Balance.
 */
import { useTranslation } from 'react-i18next';

import { useWorkspace } from '@/features/auth/session';
import { formatMoney } from '@/lib/money';
import { useDates } from '@/lib/useDates';
import { Card, SectionHeader, Text } from '@/ui';

import type { GiftBought } from '../balances';

export function GiftsBought({ gifts }: { gifts: GiftBought[] }) {
  const { t } = useTranslation();
  const dates = useDates();
  const { business } = useWorkspace();
  if (!gifts.length) return null;
  return (
    <>
      <SectionHeader title={t('giftCards.boughtFor')} />
      {gifts.map((g) => (
        <Card key={g.id} variant="outlined" testID="gift-bought">
          <Text variant="bodyStrong">{t('giftCards.gift', { to: g.to })}</Text>
          <Text variant="small" color="textSecondary" tabular>
            {t('giftCards.balanceOf', {
              balance: formatMoney(g.left_minor),
              initial: formatMoney(g.initial_minor),
            })}
          </Text>
          <Text variant="small" color="textSecondary">
            {t('giftCards.soldOn', { date: dates.at(g.created_at, business.timezone, 'd MMM yyyy') })}
          </Text>
        </Card>
      ))}
    </>
  );
}
