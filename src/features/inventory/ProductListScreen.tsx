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
  StatusPill,
  Text,
  Thumb,
} from '@/ui';

import { useInventory } from './api';

/**
 * Starter's product list: names and prices, to sell in Quick Sale. No counting, deliveries or stock value; items kept
 * from a bigger plan stay listed and open to read.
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
                label={t('products.add')}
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
              {shown.length === 0 ? (
                <EmptyState
                  illustration="no-results"
                  message={t(rows.length ? 'inventory.empty' : 'products.empty')}
                />
              ) : null}
              {[...shown.filter((i) => i.active), ...shown.filter((i) => !i.active)].map((i, n) => (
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
                  onPress={() =>
                    router.push({ pathname: '/inventory/[id]', params: { id: i.item_id } })
                  }
                />
              ))}
              <LockCard feature="stock" />
            </View>
          );
        }}
      </QueryState>
    </Screen>
  );
}

const styles = StyleSheet.create({ body: { gap: spacing.md } });
