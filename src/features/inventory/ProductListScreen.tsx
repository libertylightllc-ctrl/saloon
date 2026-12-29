import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { LockCard } from '@/features/plan/PlanLock';
import { formatMoney } from '@/lib/money';
import { can } from '@/lib/permissions';
import { spacing } from '@/theme';
import {
  Button,
  EmptyState,
  HeaderBand,
  ListRow,
  QueryState,
  Screen,
  SearchBar,
  SectionHeader,
  StatusPill,
  Text,
  Thumb,
} from '@/ui';

import { useInventory, type StockItem } from './api';

const activeFirst = (items: StockItem[]) => [...items.filter((i) => i.active), ...items.filter((i) => !i.active)];

/**
 * Starter's product list: names and prices, to sell in Quick Sale. No counting, deliveries or stock value. Products to
 * sell come first; supplies and tools kept from a bigger plan are listed below them, to read only (owner, 22 Dec 2026).
 */
export function ProductListScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { branch, role } = useWorkspace();
  const items = useInventory(branch.id);
  const [search, setSearch] = useState('');
  const owner = can(role, 'manageInventory');
  const add = () => router.push('/inventory/form');
  const find = search.trim().toLowerCase();

  const row = (i: StockItem, n: number) => (
    <ListRow
      key={i.item_id}
      testID={`item-${i.name}`}
      leading={<Thumb icon="package" index={n} size={44} />}
      title={i.name}
      meta={i.kind === 'retail' ? undefined : [t(`inventory.kinds.${i.kind}`)]}
      badges={i.active ? undefined : <StatusPill status="archived" />}
      trailing={
        i.sell_price_minor !== null ? (
          <Text variant="bodyStrong" tabular>
            {formatMoney(i.sell_price_minor)}
          </Text>
        ) : undefined
      }
      chevron
      onPress={() => router.push({ pathname: '/inventory/[id]', params: { id: i.item_id } })}
    />
  );

  return (
    <Screen
      refreshing={items.isRefetching}
      onRefresh={() => void items.refetch()}
      header={
        <HeaderBand
          title={t('sale.products')}
          subtitle={t('products.subtitle')}
          onBack
          right={
            owner ? (
              <Button
                // The short word: the long one pushed the help button off a 320-px phone in Portuguese.
                label={t('common.add')}
                icon="plus"
                size="sm"
                variant="secondary"
                onPress={add}
                testID="inventory-add"
              />
            ) : undefined
          }
        />
      }
    >
      <QueryState query={items}>
        {(rows) => {
          const shown = rows.filter((i) => !find || i.name.toLowerCase().includes(find));
          const older = activeFirst(shown.filter((i) => i.kind !== 'retail'));
          return (
            <View style={styles.body}>
              {rows.length ? (
                <SearchBar
                  value={search}
                  onChangeText={setSearch}
                  placeholder={t('products.search')}
                  testID="inventory-search"
                />
              ) : null}
              {shown.length === 0 && rows.some((i) => i.kind === 'retail') ? (
                <EmptyState illustration="no-results" icon="boxes" message={t('inventory.empty')} hint={t('emptyHint.stock')} />
              ) : null}
              {rows.some((i) => i.kind === 'retail') ? null : (
                <EmptyState illustration="no-results" icon="shoppingBag" message={t('products.empty')} hint={t('emptyHint.stock')} />
              )}
              {activeFirst(shown.filter((i) => i.kind === 'retail')).map(row)}
              {older.length ? (
                <View style={styles.older} testID="products-older">
                  <SectionHeader title={t('products.older')} />
                  <Text color="textSecondary">{t('products.olderNote')}</Text>
                </View>
              ) : null}
              {older.map(row)}
              <LockCard feature="stock" />
            </View>
          );
        }}
      </QueryState>
    </Screen>
  );
}

const styles = StyleSheet.create({ body: { gap: spacing.md }, older: { gap: spacing.xs, marginTop: spacing.md } });
