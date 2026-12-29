/**
 * Quick Sale's grid for the tab chosen: the services (all, or one category's) with Custom Item, the products, or the
 * packages and memberships on sale here (Release 3.1, brief part E).
 */
import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import type { Service, useCatalog } from '@/features/catalog/api';
import type { PickedCustomer } from '@/features/customers/CustomerPicker';
import type { StockItem } from '@/features/inventory/api';
import { petLineKey, type SalePet } from '@/features/pets/petSale';
import { useCustomerBenefits } from '@/features/prepaid/balances';
import { can } from '@/lib/permissions';
import { spacing } from '@/theme';
import { Button, Card, EmptyState, QueryState, type IconName } from '@/ui';

import type { BasketLine } from './basket';
import { prepaidLeft, type BenefitsNow } from './benefitUses';
import { ProductTile } from './ProductTile';
import { SaleCustomerRow } from './SaleCustomerRow';
import { SellPrepaid } from './SellPrepaid';
import { ServiceTile } from './ServiceTile';

/** The tab key of the packages and memberships. */
export const PREPAID_TAB = 'prepaid';

export function SaleCatalog({
  catalog,
  empty,
  tab,
  services,
  products,
  iconFor,
  lines,
  tileWidth,
  tileStyle,
  setQty,
  onAdd,
  onCustomItem,
  customer,
  onCustomer,
  pet = null,
  petRow,
}: {
  catalog: ReturnType<typeof useCatalog>;
  /** No services or products at all. */
  empty: boolean;
  tab: string;
  /** The services on the tab chosen. */
  services: Service[];
  products: StockItem[];
  iconFor: (s: Service) => IconName;
  lines: BasketLine[];
  tileWidth?: number;
  tileStyle: StyleProp<ViewStyle>;
  setQty: (key: string, qty: number, add?: BasketLine) => void;
  onAdd: (line: BasketLine) => void;
  onCustomItem: () => void;
  /** A pet grooming salon (Release 6): who the services are for, and the row that chooses it. */
  pet?: SalePet | null;
  petRow?: ReactNode;
  /** Chosen before the services (optional): the ones they have prepaid are marked. */
  customer: PickedCustomer | null;
  onCustomer: (c: PickedCustomer | null) => void;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const { role, business, branch } = useWorkspace();
  const benefits = useCustomerBenefits(business.id, branch.id, customer?.id ?? null).data as
    | BenefitsNow
    | undefined;
  const prepaidOf = (id: string) => {
    const left = customer && benefits ? prepaidLeft(id, benefits, lines, pet ?? undefined) : null;
    if (left === null) return null;
    return left === 'unlimited' ? t('sale.prepaid') : t('sale.prepaidLeft', { count: left });
  };
  const customerRow = <SaleCustomerRow customer={customer} onCustomer={onCustomer} />;
  // The tile's own line (key = the service); a line paid with a package session or a visit has a key of its own.
  const qtyOf = (id: string) => lines.find((l) => l.key === petLineKey(id, pet))?.qty ?? 0;
  const qtyOfItem = (id: string) => lines.find((l) => l.itemId === id)?.qty ?? 0;
  if (tab === PREPAID_TAB)
    return (
      <View style={styles.page}>
        {customerRow}
        <SellPrepaid width={tileWidth} onAdd={onAdd} />
      </View>
    );
  return (
    <View style={styles.page}>
      {customerRow}
      {petRow}
      <QueryState
        query={catalog}
        isEmpty={() => empty}
        empty={
          <EmptyState
            illustration="no-results"
            icon="scissors"
            message={t('sale.noServices')}
            hint={t('emptyHint.services')}
            actionLabel={can(role, 'manageServices') ? t('services.add') : undefined}
            onAction={can(role, 'manageServices') ? () => router.push('/services/form') : undefined}
          />
        }
      >
        {() => (
          <View style={styles.grid}>
            {tab === 'products'
              ? products.map((item, i) => (
                  <ProductTile
                    key={item.item_id}
                    item={item}
                    index={i}
                    width={tileWidth}
                    qty={qtyOfItem(item.item_id)}
                    onChange={(n) =>
                      setQty(`item-${item.item_id}`, n, {
                        key: `item-${item.item_id}`,
                        kind: 'retail',
                        itemId: item.item_id,
                        unit: item.unit,
                        name: item.name,
                        unitPriceMinor: item.sell_price_minor ?? 0,
                        qty: n,
                      })
                    }
                  />
                ))
              : null}
            {(tab === 'products' ? [] : services).map((service, i) => (
              <ServiceTile
                key={service.id}
                service={service}
                icon={iconFor(service)}
                index={i}
                width={tileWidth}
                qty={qtyOf(service.id)}
                prepaid={prepaidOf(service.id)}
                onChange={(n) =>
                  setQty(petLineKey(service.id, pet), n, {
                    key: petLineKey(service.id, pet),
                    kind: 'service',
                    serviceId: service.id,
                    name: service.name,
                    unitPriceMinor: service.price_minor,
                    qty: n,
                    ...(pet ? { pet } : {}),
                  })
                }
              />
            ))}
            <Card variant="outlined" padding={spacing.md} style={tileStyle}>
              <Button
                label={t('sale.customItem')}
                icon="plus"
                variant="ghost"
                size="md"
                onPress={onCustomItem}
                wrap
                testID="custom-item"
              />
            </Card>
          </View>
        )}
      </QueryState>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { gap: spacing.md },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
});
