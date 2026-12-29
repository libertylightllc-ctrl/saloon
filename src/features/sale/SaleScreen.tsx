import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { useCatalog } from '@/features/catalog/api';
import { withPerson } from '@/features/catalog/staffPrices';
import { useInventory } from '@/features/inventory/api';
import type { PickedCustomer } from '@/features/customers/CustomerPicker';
import { useGuestGroup } from '@/features/groups/api';
import { isGuestVisit } from '@/features/groups/guests';
import { GuestSaleRow } from '@/features/groups/GuestSaleRow';
import { useHomeSettings } from '@/features/home/api';
import { priceAt, servicesAt } from '@/features/home/homeBooking';
import { useLocked } from '@/features/plan/locks';
import { useAppointment } from '@/features/queue/api';
import { saleForOf, servicesFor, usePetSale, visitLines, type SalePet } from '@/features/pets/petSale';
import { SalePetRow } from '@/features/pets/SalePetRow';
import type { SaleResult } from '@/features/sales/api';
import { useTax } from '@/features/tax/useTax';
import { useBasketTax } from '@/features/tax/useTaxData';
import { findByWords } from '@/lib/findByWords';
import { formatMoney } from '@/lib/money';
import { spacing, useTheme } from '@/theme';
import { Button, HeaderBand, Screen, SearchBar, Text, useTwoPane } from '@/ui';
import { useHoldUpdate } from '@/features/update/hold';

import { basketTotals, withQty, type BasketLine } from './basket';
import { CheckoutSheet, type CheckoutProps } from './CheckoutSheet';
import { CustomItemSheet, type CustomKind } from './CustomItemSheet';
import { PREPAID_TAB, SaleCatalog } from './SaleCatalog';
import { SalePanel } from './SalePanel';
import { bookedAddOns, saleLines } from './saleAddOns';
import { SaleDoneSheet } from './SaleDoneSheet';
import { usePrepaidOnSale } from './SellPrepaid';
import { useSaleParams } from './useSaleParams';

/** `visitOnly`: a stylist taking the payment of their own home visit, without Quick Sale; `onFinished` after it. */
export function SaleScreen({ visitOnly, onFinished }: { visitOnly?: boolean; onFinished?: () => void } = {}) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const { business, branch, role, employeeId: me } = useWorkspace();
  const tax = useTax();
  const engine = useBasketTax();
  // A staff member's sale is their own (owner, 2026-10-19); others choose who served at checkout.
  const ownStaff = role === 'staff' ? me : null;
  const catalog = useCatalog(business.id);
  const inventory = useInventory(branch.id);
  const prepaid = usePrepaidOnSale();

  const [category, setCategory] = useState('all');
  const [find, setFind] = useState('');
  const locked = useLocked();
  const [basket, setLines] = useState<BasketLine[]>([]);
  const [customer, setCustomer] = useState<PickedCustomer | null>(null);
  const [guestName, setGuestName] = useState('');
  const [employeeId, setEmployeeId] = useState<string | null>(ownStaff);
  const [checkout, setCheckout] = useState(false);
  const [customOpen, setCustomOpen] = useState<CustomKind | null>(null);
  const [done, setDone] = useState<(SaleResult & { method: string | null }) | null>(null);
  const [prefilledFor, setPrefilledFor] = useState<string | null>(null);
  // A new version of the app never reloads in the middle of a sale.
  useHoldUpdate(basket.length > 0 || customer !== null || guestName !== '' || checkout || customOpen !== null || done !== null);
  // Opened from a customer's page (Sell Package / Sell Membership) or the Gift Cards page (Release 3.1).
  const params = useSaleParams({
    customer: setCustomer,
    prepaid: () => setCategory(PREPAID_TAB),
    giftCard: () => setCustomOpen('gift_card'),
  });
  const appointment = useAppointment(branch.id, params.appointment);

  // Complete from the queue → basket, customer and staff come from the appointment.
  // (State is adjusted during render when the source changes — no effect round-trip.)
  const appt = appointment.data;
  const visit = appt?.home_visits ?? null;
  const settings = useHomeSettings();
  // A pet grooming salon (Release 6): the arrived pets of the booking on one bill, and who the next service is for.
  const isPets = branch.mode === 'pets';
  // A group booking (Release 7): the guests who are here on one bill, the customer's who booked; or a bill for each.
  const isGroup = isGuestVisit(appt);
  const booker = useGuestGroup(branch.id, isGroup ? appt!.group_id : null);
  const petSale = usePetSale(isPets || isGroup ? appt : undefined, ownStaff);
  const pays = isGroup && (petSale.ids || appt!.customer_id) ? { id: booker.data?.customer_id ?? null, name: booker.data?.customer_name ?? null } : { id: appt?.customer_id ?? null, name: appt?.customer_name ?? null };
  const [pet, setPet] = useState<SalePet | null>(null);
  const filledWith = appt && (petSale.ids ? petSale.ids.join() : appt.id);
  if (appt && petSale.ready && (!isGroup || !booker.isPending) && prefilledFor !== filledWith) {
    setPrefilledFor(filledWith!);
    setPet(isPets || isGroup ? saleForOf(appt, petSale.ids !== null) : null);
    setLines(
      isPets || isGroup ? visitLines(petSale.visits) : appt.appointment_services.map((s) => ({
        key: s.service_id,
        kind: 'service',
        serviceId: s.service_id,
        name: s.name_snapshot,
        unitPriceMinor: s.price_minor,
        qty: 1,
        booked: true,
        ...bookedAddOns(appt, s.service_id),
      })),
    );
    setCustomer(pays.id ? { id: pays.id, name: pays.name ?? '' } : null);
    setGuestName(pays.id ? '' : (pays.name ?? ''));
    setEmployeeId(ownStaff ?? appt.employee_id);
  }
  // Release 7: a service costs what the person who does it charges; the booking's own when nobody else is chosen.
  const priceOf = employeeId ?? appt?.employee_id ?? null;
  const lines = saleLines(basket, catalog.data?.services ?? [], priceOf, Boolean(visit));
  // The last line taken off in checkout: nothing is left to pay, so it closes on the empty basket.
  if (checkout && lines.length === 0) setCheckout(false);
  // A customer opened by id only gets their name once it is read.
  const picked =
    customer && !customer.name
      ? { ...customer, name: params.customerName(customer.id) ?? '' }
      : customer;

  const services = useMemo(
    () => {
      const active = (catalog.data?.services ?? []).filter((s) => s.status === 'active' && s.for_pets === isPets);
      if (isPets) return visit ? servicesFor(servicesAt(active, 'home'), pet, 'home') : servicesFor(active, pet);
      // At a home visit: what is done at home, at its price there.
      return visit ? servicesAt(active, 'home').map((s) => ({ ...s, price_minor: priceAt(s, 'home') })) : active.map((s) => withPerson(s, pet?.groomerId ?? priceOf));
    },
    [catalog.data, visit, isPets, pet, priceOf],
  );
  const categories = (catalog.data?.categories ?? []).filter((c) =>
    services.some((s) => s.category_id === c.id),
  );
  const products = (inventory.data ?? []).filter(
    (i) => i.kind === 'retail' && i.active && i.sell_price_minor !== null,
  );
  // What is typed is looked for in every service and product, whatever the tab.
  const foundServices = findByWords(find, services, (s) => s.name);
  const foundProducts = findByWords(find, products, (i) => i.name);
  const deposit = isPets || isGroup ? petSale.deposit : appt?.deposit_status === 'held' ? appt.deposit_minor : 0;
  const home = visit
    ? {
        travel: { fee: Number(visit.fee_minor), tax: settings.travelTax },
        stylist: appt?.employees?.full_name ?? null,
      }
    : null;
  const totals = basketTotals(lines, { tax: tax.rule, engine, deposit, travel: home?.travel });
  // Tablets and computers: the services in as many columns as fit beside the always-open sale panel.
  const twoPane = useTwoPane();
  const [gridWidth, setGridWidth] = useState(0);
  const columns = Math.max(2, Math.min(5, Math.floor(gridWidth / 200)));
  const tileWidth =
    twoPane && gridWidth > 0
      ? Math.floor((gridWidth - (columns - 1) * spacing.md) / columns)
      : undefined;

  const setQty = (key: string, qty: number, add?: BasketLine) =>
    setLines((all) => withQty(all, key, qty, add));

  const reset = () => {
    setLines([]);
    setCustomer(null);
    setGuestName('');
    setEmployeeId(ownStaff);
    setPrefilledFor(null);
    setPet(null);
    petSale.setAlone(false);
    params.clear();
  };

  // Another customer: the last one's pets are not theirs. Lines of a booking stay with their booking.
  const changeCustomer = (c: PickedCustomer | null) => {
    setCustomer(c);
    if (!isPets || appt || c?.id === customer?.id) return;
    setPet(null);
    setLines((all) => all.filter((l) => !l.pet?.petId));
  };

  const checkoutProps: CheckoutProps = {
    lines,
    onQtyChange: (key, qty) => setQty(key, qty),
    onLines: setLines,
    onPriceChange: (key, price) =>
      setLines((all) =>
        all.map((l) => (l.key === key ? { ...l, unitPriceMinor: price, priceChanged: true } : l)),
      ),
    customer: picked,
    onCustomer: changeCustomer,
    guestName,
    onGuestName: setGuestName,
    employeeId,
    priceOf,
    onEmployee: setEmployeeId,
    appointmentId: appt?.id ?? null,
    appointmentIds: petSale.ids,
    deposit,
    home,
    onSaved: (result, method) => {
      setCheckout(false);
      reset();
      setDone({ ...result, method });
    },
  };

  const catalogView = (
    <SaleCatalog
      catalog={catalog}
      empty={services.length === 0 && products.length === 0}
      tab={category}
      tabs={[
        { key: 'all', label: t('sale.all') },
        ...categories.map((c) => ({ key: c.id, label: c.name })),
        ...(products.length ? [{ key: 'products', label: t('sale.products') }] : []),
        ...(prepaid.any || category === PREPAID_TAB ? [{ key: PREPAID_TAB, label: t('sale.tabs.prepaid') }] : []),
      ]}
      onTab={(key) => {
        setCategory(key);
        setFind('');
      }}
      finding={foundServices !== null}
      services={foundServices ?? (category === 'products' ? [] : services.filter((s) => category === 'all' || s.category_id === category))}
      products={foundProducts ?? (category === 'products' ? products : [])}
      lines={lines}
      tileWidth={tileWidth}
      setQty={setQty}
      onAdd={(line) => setLines((all) => [...all, line])}
      onCustomItem={() => setCustomOpen('service')}
      onGiftCard={locked('gift_cards') ? undefined : () => setCustomOpen('gift_card')}
      customer={picked}
      onCustomer={changeCustomer}
      pet={pet}
      petRow={isPets ? <SalePetRow state={petSale} customerId={picked?.id ?? null} pet={pet} onPet={setPet} /> : isGroup ? <GuestSaleRow state={petSale} guest={pet} onGuest={setPet} /> : null}
    />
  );

  return (
    <>
      <Screen
        insetBottom={false}
        width="full"
        scroll={!twoPane}
        refreshing={catalog.isRefetching}
        onRefresh={() => {
          void catalog.refetch();
          void inventory.refetch();
        }}
        header={
          <HeaderBand
            title={visitOnly ? t('homeVisits.steps.pay') : t('sale.title')}
            onBack={visitOnly || undefined}
            subtitle={
              appt
                ? t('sale.forCustomer', { name: pays.name ?? t('queue.guest') })
                : t('sale.subtitle')
            }
          >
            <SearchBar value={find} onChangeText={setFind} placeholder={t('sale.find')} testID="sale-find" />
          </HeaderBand>
        }
        footer={
          twoPane ? undefined : (
            <View style={[styles.footer, { backgroundColor: colors.band, borderRadius: radius.card }]}>
              <View style={styles.flex}>
                <Text variant="small" color="onBandMuted">
                  {totals.count
                    ? t('sale.basketCount', { n: totals.count })
                    : t('sale.basketEmpty')}
                </Text>
                <Text variant="h3" weight="bold" color="onBand" tabular testID="basket-total">
                  {formatMoney(totals.total)}
                </Text>
              </View>
              <Button
                label={t('sale.checkout')}
                size="md"
                variant="dark"
                disabled={!totals.count}
                onPress={() => setCheckout(true)}
                testID="checkout"
              />
            </View>
          )
        }
      >
        {twoPane ? (
          <View style={styles.split}>
            <ScrollView
              style={styles.flex}
              contentContainerStyle={styles.gridPad}
              showsVerticalScrollIndicator={false}
              onLayout={(e) => setGridWidth(e.nativeEvent.layout.width)}
            >
              {catalogView}
            </ScrollView>
            <SalePanel {...checkoutProps} onClear={reset} />
          </View>
        ) : (
          catalogView
        )}
      </Screen>
      <CustomItemSheet
        open={customOpen !== null}
        startKind={customOpen ?? 'service'}
        onClose={() => setCustomOpen(null)}
        onAdd={(name, price, kind, gift) =>
          setLines((all) => [
            ...all,
            kind === 'gift_card'
              ? {
                  key: `gift-${all.length}`,
                  kind: 'gift_card',
                  name,
                  unitPriceMinor: price,
                  qty: 1,
                  ...(gift ? { gift } : {}),
                }
              : {
                  key: `custom-${all.length}-${name}`,
                  kind: 'custom',
                  name,
                  unitPriceMinor: price,
                  qty: 1,
                  ...(kind === 'product' ? { category: 'product' as const } : {}),
                },
          ])
        }
      />
      {twoPane ? null : (
        <CheckoutSheet open={checkout} onClose={() => setCheckout(false)} {...checkoutProps} />
      )}
      <SaleDoneSheet
        sale={done}
        onClose={() => {
          setDone(null);
          onFinished?.();
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  footer: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, paddingStart: spacing.lg, padding: spacing.md },
  split: { flex: 1, minHeight: 0, flexDirection: 'row', gap: spacing['2xl'] },
  gridPad: { paddingBottom: spacing['2xl'] },
});
