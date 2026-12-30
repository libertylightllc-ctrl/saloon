import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AddOnPicker } from '@/features/catalog/AddOnPicker';
import { hasAddOns } from '@/features/catalog/addOns';
import type { Service } from '@/features/catalog/api';
import type { SalePet } from '@/features/pets/petSale';
import { formatMoney, type Minor } from '@/lib/money';
import { spacing } from '@/theme';
import { Button, Card, IconButton, MoneyInput, Stepper, Text } from '@/ui';

import { lineTitle, type BasketLine } from './basket';
import { isPrepaidUse } from './benefitLines';
import { joiningFees } from './checkoutRules';
import { withAddOn } from './saleAddOns';

/**
 * The basket's lines with their quantities. Logins that may change a service's price at checkout (owner; a manager
 * with a reason; the front desk with a manager's PIN) get a pencil that opens the price under the line. A new
 * membership's joining fee follows, on a line of its own (it goes with the membership: no quantity of its own).
 */
export function CheckoutLines({
  lines,
  onQtyChange,
  onPriceChange,
  canChangePrice,
  listPrice,
  services,
  onLines,
  travel = 0,
  children,
}: {
  /** The totals, under the lines. */
  children?: ReactNode;
  /** The price list, for each service's add-ons (Release 7). */
  services: readonly Service[];
  onLines: (update: (lines: BasketLine[]) => BasketLine[]) => void;
  /** A home visit's travel fee (Release 4): the last line, not to be changed here. */
  travel?: Minor;
  lines: BasketLine[];
  onQtyChange: (key: string, qty: number) => void;
  onPriceChange?: (key: string, price: Minor) => void;
  canChangePrice: boolean;
  listPrice: (serviceId: string, pet?: SalePet) => Minor | undefined;
}) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState<string | null>(null);
  const [adding, setAdding] = useState<string | null>(null);
  return (
    <Card variant="outlined" style={styles.card}>
      {lines.map((line) => {
        const list = line.serviceId ? listPrice(line.serviceId, line.pet) : undefined;
        const service = line.kind === 'service' ? services.find((s) => s.id === line.serviceId) : undefined;
        const editable = canChangePrice && !!onPriceChange && line.kind === 'service' && !line.use;
        // One package or membership a line, one session or visit a line (as the server takes them).
        const single = line.kind === 'package' || line.kind === 'membership' || isPrepaidUse(line);
        return (
          <View key={line.key} style={styles.item}>
            <View style={styles.line}>
              <View style={styles.flex}>
                <Text variant="bodyStrong">
                  {lineTitle(line)}
                </Text>
                <Text
                  variant="small"
                  color={line.priceChanged ? 'primaryText' : 'textSecondary'}
                  tabular
                >
                  {isPrepaidUse(line)
                    ? line.use!.from
                    : formatMoney(line.unitPriceMinor * line.qty)}
                  {line.use?.kind === 'membership_off' ? ` · ${line.use.from}` : ''}
                  {line.priceChanged && list !== undefined
                    ? ` · ${t('sale.listPrice', { amount: formatMoney(list) })}`
                    : ''}
                </Text>
              </View>
              {editable ? (
                <IconButton
                  icon="pencil"
                  variant="plain"
                  accessibilityLabel={t('sale.changePriceOf', { name: line.name })}
                  onPress={() => setEditing(editing === line.key ? null : line.key)}
                  testID={`price-edit-${line.name}`}
                />
              ) : null}
              <Stepper
                value={line.qty}
                max={single ? 1 : undefined}
                onChange={(n) => onQtyChange(line.key, n)}
                itemLabel={line.name}
                showAddAtZero={false}
              />
            </View>
            {editable && editing === line.key ? (
              <MoneyInput
                label={t('sale.priceFor', { name: line.name })}
                value={line.unitPriceMinor}
                onChange={(v) => onPriceChange!(line.key, v ?? 0)}
                testID={`price-${line.name}`}
              />
            ) : null}
            {(line.addOns ?? []).map((o) => (
              <View key={o.id} style={[styles.line, styles.addOn]} testID={`line-add-on-${o.name}`}>
                <Text variant="small" style={styles.flex}>
                  {`+ ${o.name}`}
                </Text>
                <Text variant="small" tabular>
                  {formatMoney(o.price_minor * line.qty)}
                </Text>
              </View>
            ))}
            {service && hasAddOns([service]) ? (
              <>
                <View style={styles.start}>
                  <Button
                    label={t('addOns.title')}
                    icon={adding === line.key ? 'chevronDown' : 'plus'}
                    size="sm"
                    variant="ghost"
                    onPress={() => setAdding(adding === line.key ? null : line.key)}
                    testID={`add-ons-${line.name}`}
                  />
                </View>
                {adding === line.key ? (
                  <AddOnPicker
                    services={[service]}
                    picked={(line.addOns ?? []).map((o) => o.id)}
                    onToggle={(id) => onLines((all) => all.map((l) => (l.key === line.key ? withAddOn(l, service, id) : l)))}
                    testID="sale-add-on"
                  />
                ) : null}
              </>
            ) : null}
          </View>
        );
      })}
      {joiningFees(lines).map((fee) => (
        <View key={fee.key} style={styles.line} testID={`joining-fee-${fee.name}`}>
          <View style={styles.flex}>
            <Text variant="bodyStrong">{t('prepaid.receipt.joiningFee')}</Text>
            <Text variant="small" color="textSecondary">
              {fee.name}
            </Text>
          </View>
          <Text variant="bodyStrong" tabular>
            {formatMoney(fee.unitPriceMinor)}
          </Text>
        </View>
      ))}
      {travel > 0 ? (
        <View style={styles.line} testID="travel-fee-line">
          <Text variant="bodyStrong" style={styles.flex}>
            {t('homeVisits.travelFee')}
          </Text>
          <Text variant="bodyStrong" tabular>
            {formatMoney(travel)}
          </Text>
        </View>
      ) : null}
      {children}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.sm },
  item: { gap: spacing.sm },
  addOn: { paddingStart: spacing.md },
  start: { flexDirection: 'row' },
  line: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1 },
});
