import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { useLocked } from '@/features/plan/locks';
import { can } from '@/lib/permissions';
import { spacing } from '@/theme';
import { Button, EmptyState, HeaderBand, QueryState, Screen, SearchBar, SegmentTabs } from '@/ui';

import { useGiftCards } from './api';
import { GiftCardLasts } from './GiftCardLasts';
import { GiftCardRow } from './GiftCardRow';
import { filterGiftCards, type GiftCardTab } from './list';

/**
 * Gift Cards (Release 3.1, the owner's answer of 20 Dec): search by code, customer or phone; Active and Used Up; each
 * card's uses with links to their sales. Sell Gift Card opens Quick Sale on its gift card item.
 */
export function GiftCardsScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { business, role, rules } = useWorkspace();
  const cards = useGiftCards(business.id);
  const [tab, setTab] = useState<GiftCardTab>('active');
  const [search, setSearch] = useState('');
  const shown = useMemo(
    () => filterGiftCards(cards.data ?? [], tab, search),
    [cards.data, tab, search],
  );
  const sell = () => router.push({ pathname: '/sale', params: { item: 'gift_card' } });
  const locked = useLocked()('gift_cards');
  const searching = search.trim().length > 0;
  const canOpenSales = can(role, 'viewSales', rules);

  return (
    <Screen
      refreshing={cards.isRefetching}
      onRefresh={() => void cards.refetch()}
      header={
        <HeaderBand title={t('more.rows.giftCards')} onBack>
          <SearchBar
            value={search}
            onChangeText={setSearch}
            placeholder={t('giftCards.search')}
            testID="gift-cards-search"
          />
          <SegmentTabs<GiftCardTab>
            items={[
              { key: 'active', label: t('giftCards.tabActive') },
              { key: 'usedUp', label: t('giftCards.tabUsedUp') },
            ]}
            value={tab}
            onChange={setTab}
            testID="gift-cards-tab"
          />
        </HeaderBand>
      }
    >
      <QueryState
        query={cards}
        isEmpty={() => shown.length === 0}
        empty={
          <EmptyState
            illustration="no-results"
            message={
              searching
                ? t('giftCards.noMatch')
                : t(tab === 'active' ? 'giftCards.empty' : 'giftCards.emptyUsedUp')
            }
            actionLabel={tab === 'active' && !searching && !locked ? t('giftCards.sell') : undefined}
            onAction={tab === 'active' && !searching ? sell : undefined}
          />
        }
      >
        {() => (
          <View style={styles.list} testID={`gift-cards-${tab}`}>
            {/* In the page, not the header: its words don't fit beside the title on a small phone. */}
<<<<<<< plans-in-free-time
            {locked ? null : (
              <Button
                label={t('giftCards.sell')}
                icon="plus"
                variant="secondary"
                size="md"
                onPress={sell}
                testID="gift-cards-sell"
              />
            )}
=======
            <Button
              label={t('giftCards.sell')}
              icon="plus"
              variant="secondary"
              size="md"
              onPress={sell}
              testID="gift-cards-sell"
            />
            {tab === 'active' && !searching ? <GiftCardLasts /> : null}
>>>>>>> prepaid-clarity
            {shown.map((card) => (
              <GiftCardRow
                key={card.id}
                card={card}
                timeZone={business.timezone}
                canOpenSales={canOpenSales}
              />
            ))}
          </View>
        )}
      </QueryState>
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.sm },
});
