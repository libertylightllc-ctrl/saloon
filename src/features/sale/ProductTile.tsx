import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { StockItem } from '@/features/inventory/api';
import { qtyText, stockPill } from '@/features/inventory/labels';
import { useLocked } from '@/features/plan/locks';
import { StatusPill, Text } from '@/ui';

import { SaleTile } from './SaleTile';

/** A retail product on the sale page: price and what is on the shelf. */
export function ProductTile({ item, qty, onChange, width }: { item: StockItem; qty: number; onChange: (n: number) => void; width?: number }) {
  // Starter keeps names and prices only: no stock is counted.
  const counted = !useLocked()('stock');
  const { t } = useTranslation();
  return (
    <SaleTile name={item.name} price={item.sell_price_minor ?? 0} qty={qty} onChange={onChange} width={width} testID={`product-${item.name}`}>
      {counted ? (
        <Text variant="small" color="textSecondary">
          {t('sale.inStock', { qty: qtyText(item.qty, item.unit, t) })}
        </Text>
      ) : null}
      {counted && item.low ? (
        <View style={styles.low}>
          <StatusPill {...stockPill(item, t)} />
        </View>
      ) : null}
    </SaleTile>
  );
}

const styles = StyleSheet.create({ low: { flexDirection: 'row', paddingTop: 4 } });
