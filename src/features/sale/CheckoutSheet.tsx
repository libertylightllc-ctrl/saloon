import * as Crypto from 'expo-crypto';
import { useState, type ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ApprovalPanel } from '@/features/approvals/ApprovalSheet';
import { isApprovalNeeded, type ApprovalRequest } from '@/features/approvals/api';
import { useWorkspace } from '@/features/auth/session';
import { useCatalog } from '@/features/catalog/api';
import { recipeText } from '@/features/catalog/recipeText';
import { CustomerPicker, type PickedCustomer } from '@/features/customers/CustomerPicker';
import { useTerms } from '@/features/mode/useTerms';
import { groomerMissing } from '@/features/pets/petSale';
import { useEmployees } from '@/features/queue/api';
import { takesClients } from '@/features/staff/roles';
import {
  useCreateSale,
  type GiftCardBalance,
  type PaymentMethod,
  type SaleResult,
} from '@/features/sales/api';
import { useTax } from '@/features/tax/useTax';
import { useBasketTax } from '@/features/tax/useTaxData';
import { formatMoney, sum, type Minor } from '@/lib/money';
import { can } from '@/lib/permissions';
import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import { BottomSheet, Button, FormError, Text, TextField } from '@/ui';

import { basketTotals, paidBy, type BasketLine } from './basket';
import { needsCustomer, salePayload, stockUsed } from './benefitLines';
import { errorValues } from './benefitUses';
import { CheckoutBenefits, useCheckoutBenefits } from './CheckoutBenefits';
import { CashReceived } from './CashReceived';
import { CheckoutBar } from './CheckoutBar';
import { CheckoutExtras } from './CheckoutExtras';
import { CheckoutLines } from './CheckoutLines';
import {
  CheckoutNote,
  CheckoutStaff,
  PaymentChoice,
  PhoneRequired,
  type Method,
} from './CheckoutParts';
import { needsPhone, phoneMissing, phoneOf, prepaidOnly } from './checkoutRules';
import { CheckoutTotals } from './CheckoutTotals';
import { HomeCashNote } from './HomeCashNote';
import { homeCash, type TravelFee } from './travelLine';
import { useCheckoutLimits, type CheckoutApprovals } from './useCheckoutLimits';
import { usePairCheckout } from './usePairCheckout';
import { useTipPerson } from './useTipPerson';

export interface CheckoutProps {
  lines: BasketLine[];
  onQtyChange: (key: string, qty: number) => void;
  /** Change the lines (a service paid with a package session, a membership paid…). */
  onLines: (update: (lines: BasketLine[]) => BasketLine[]) => void;
  /** A service's price changed at checkout (logins that may, brief B2). */
  onPriceChange?: (key: string, price: Minor) => void;
  customer: PickedCustomer | null;
  onCustomer: (c: PickedCustomer | null) => void;
  guestName: string;
  onGuestName: (name: string) => void;
  employeeId: string | null;
  /** Whose price a service has (Release 7): the person chosen, else the booking's. */
  priceOf: string | null;
  onEmployee: (id: string | null) => void;
  appointmentId: string | null;
  /** Several pets' bookings paid together (Release 6). */
  appointmentIds?: string[] | null;
  deposit: Minor;
  /** A home visit (Release 4): its travel fee, and whose name the cash stays under. */
  home?: { travel: TravelFee; stylist: string | null } | null;
  /** method is 'deposit' when the held deposit covered the whole bill. */
  /** method: how it was paid; null when nothing was (a session, a membership visit or a free reward covered it). */
  onSaved: (result: SaleResult, method: string | null) => void;
  /** Closes the sheet when a button in it opens another page; nothing to close beside Quick Sale. */
  onLeave?: () => void;
}

/** Phones: checkout in a sheet over Quick sale. */
export function CheckoutSheet({
  open,
  onClose,
  ...props
}: CheckoutProps & { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <BottomSheet open={open} onClose={onClose} title={t('sale.checkout')} snapPoints={['92%']}>
      <CheckoutForm {...props} onLeave={onClose} />
    </BottomSheet>
  );
}

/** Customer, staff, the lines, discount and tip, payment and totals, and Save (the sheet, or the side panel). */
export function CheckoutForm(props: CheckoutProps) {
  const { t } = useTranslation();
  const dates = useDates();
  const terms = useTerms();
  const { business, branch, role, employeeId: me } = useWorkspace();
  const tax = useTax();
  const engine = useBasketTax();
  const employees = useEmployees(branch.id);
  // A staff member sells in their own name only (owner, 2026-10-19; the server makes sure of it too).
  const choosable = (employees.data ?? []).filter((e) => role !== 'staff' || e.id === me);
  const catalog = useCatalog(business.id);
  const create = useCreateSale(business.id, branch.id);

  const [discount, setDiscount] = useState<Minor | null>(null);
  const [tip, setTip] = useState<Minor | null>(null);
  const [method, setMethod] = useState<Method>('cash');
  const [split, setSplit] = useState<Record<PaymentMethod, Minor | null>>({
    cash: null,
    card: null,
    wallet: null,
  });
  const [giftCard, setGiftCard] = useState<GiftCardBalance | null>(null);
  // One reference per sale: a double tap or a retry after a timeout returns the same sale.
  // A fresh one is drawn only after a sale is saved.
  const [clientRef, setClientRef] = useState(() => Crypto.randomUUID());
  // Above the limits (brief B2): a manager gives a reason; the front desk and stylists a manager's or the owner's PIN.
  const [discountReason, setDiscountReason] = useState('');
  const [priceReason, setPriceReason] = useState('');
  const [approvals, setApprovals] = useState<CheckoutApprovals>({});
  const [asking, setAsking] = useState<ApprovalRequest | null>(null);
  const [inDrawer, setInDrawer] = useState(false);
  const atHome = Boolean(props.home);
  const perks = useCheckoutBenefits(props.lines, props.customer?.id ?? null, atHome);
  const noCustomer = needsCustomer(props.lines) && !props.customer;
  // Only packages and memberships: no tip, no guest name, "Sold By" (Release 3.1, brief part E).
  const onlyPrepaid = prepaidOnly(props.lines);
  // A package or a new membership needs the customer's phone (H 28), as the server checks; said before saving.
  const phone = props.customer ? phoneOf(props.customer, perks.benefits) : undefined;
  const noPhone = Boolean(
    props.customer && needsPhone(props.lines) && phone !== undefined && phoneMissing(phone),
  );

  // Cash rounding (Canada, Australia, New Zealand…) only when it is all paid in cash, as the server decides.
  const allCash =
    method === 'cash' ||
    (method === 'split' && !split.card && !split.wallet && (split.cash ?? 0) > 0);
  const totals = basketTotals(props.lines, {
    tax: tax.rule,
    engine,
    discount,
    tip: onlyPrepaid ? null : tip,
    deposit: props.deposit,
    giftCard: giftCard?.balance_minor ?? null,
    cash: allCash,
    rewards: perks.rewards,
    travel: props.home?.travel,
  });
  const sellsGiftCard = props.lines.some((l) => l.kind === 'gift_card');
  // The bill's own discount; its limit is on what is left after the lines' own (rewards, points, % off), as on the server.
  const billDiscount = totals.discount - totals.ownDiscount;
  const limits = useCheckoutLimits(
    props.lines,
    billDiscount,
    totals.subtotal - totals.travel - totals.ownDiscount,
    atHome,
    props.priceOf,
  );
  const { needDiscountReason, needPriceReason } = limits;
  const splitPaid = sum(Object.values(split).map((v) => v ?? 0));
  const payments =
    totals.due === 0
      ? []
      : method === 'split'
        ? (Object.entries(split) as [PaymentMethod, Minor | null][])
            .filter(([, v]) => (v ?? 0) > 0)
            .map(([m, v]) => ({ method: m, amount_minor: v! }))
        : [{ method, amount_minor: totals.due }];
  // Cash of a home visit: with the stylist until handed in, unless the front desk says it is in the drawer already.
  const cash = atHome ? homeCash(payments) : 0;
  const paymentOk = method !== 'split' || totals.due === 0 || splitPaid === totals.due;

  const staff = (employees.data ?? []).find((e) => e.id === props.employeeId);
  // A basket of only packages or memberships needs a customer: no Guest Name.
  const pickerProps: ComponentProps<typeof CustomerPicker> = {
    value: props.customer,
    onChange: props.onCustomer,
    guestName: props.guestName,
    onGuestName: props.onGuestName,
    guest: !onlyPrepaid,
  };
  // Pet salons with groomers: who groomed, so the commission is somebody's.
  const noGroomer =
    branch.mode === 'pets' &&
    choosable.some((e) => takesClients(e.role_title)) &&
    groomerMissing(props.lines, props.employeeId, Boolean(props.appointmentIds));
  // A bather and a groomer: whose part is whose, and who the tip is for (Release 6B).
  const pair = usePairCheckout({
    lines: props.lines,
    onLines: props.onLines,
    services: catalog.data?.services ?? [],
    people: (employees.data ?? []).filter((e) => takesClients(e.role_title)),
    employeeId: props.employeeId,
    together: Boolean(props.appointmentIds),
    atHome: atHome || branch.mode !== 'pets',
    tip: totals.tip,
  });
  const tipPerson = useTipPerson({
    tip: totals.tip,
    lines: props.lines,
    employeeId: props.employeeId,
    people: choosable,
    own: role === 'staff' ? me : null,
    shared: pair.names !== null,
  });
  const stock = recipeText(stockUsed(props.lines, catalog.data?.services ?? []), t, ', ');

  const save = (have: CheckoutApprovals = approvals) => {
    const missing = limits.pinsNeeded(have)[0];
    if (missing) {
      setAsking(missing);
      return;
    }
    create.mutate(
      {
        client_ref: clientRef,
        appointment_id: props.appointmentId,
        ...(props.appointmentIds ? { appointment_ids: props.appointmentIds } : {}),
        customer_id: props.customer?.id ?? null,
        employee_id: props.employeeId,
        approvals: { discount: have.discount?.id, price_change: have.price_change?.id },
        discount_reason: needDiscountReason ? discountReason.trim() : undefined,
        price_reason: needPriceReason ? priceReason.trim() : undefined,
        lines: salePayload(props.lines),
        ...perks.payload,
        discount_minor: billDiscount,
        tip_minor: totals.tip,
        ...tipPerson.payload,
        ...pair.payload,
        payments,
        ...(cash > 0 && inDrawer && role !== 'staff' ? { cash_in_drawer: true } : {}),
        ...(giftCard && totals.giftCard > 0
          ? { gift_card: { code: giftCard.code, amount_minor: totals.giftCard } }
          : {}),
      },
      {
        onSuccess: (result) => {
          setClientRef(Crypto.randomUUID());
          setDiscount(null);
          setTip(null);
          setSplit({ cash: null, card: null, wallet: null });
          setGiftCard(null);
          setDiscountReason('');
          setPriceReason('');
          setApprovals({});
          setInDrawer(false);
          pair.reset();
          tipPerson.reset();
          perks.reset();
          props.onSaved(result, paidBy(totals, method));
        },
        // The limits changed meanwhile: read them again; the next Save asks for what is needed now.
        onError: (error) => {
          if (isApprovalNeeded(error)) {
            setApprovals({});
            void limits.controls.refetch();
          }
        },
      },
    );
  };

  // Asked for a PIN: only that question shows; Back returns to the bill as it was.
  if (asking)
    return (
      <ApprovalPanel
        request={asking}
        onBack={() => setAsking(null)}
        onApproved={(approved) => {
          const have = {
            ...approvals,
            [asking.action]: { ...approved, amount: asking.amount ?? 0 },
          };
          setApprovals(have);
          setAsking(null);
          save(have);
        }}
      />
    );

  return (
    <>
      <View style={styles.section}>
        <Text variant="bodyStrong">{terms.customer}</Text>
        {/* `guest`: CustomerPicker hides Guest Name when false (a package or membership is sold to a named customer). */}
        <CustomerPicker {...pickerProps} />
      </View>
      <CheckoutStaff
        label={onlyPrepaid ? t('sale.soldBy') : pair.asksForSale ? t('pets.sale.whoGroomed') : terms.staff}
        people={choosable}
        selected={props.employeeId}
        locked={role === 'staff'}
        onSelect={props.onEmployee}
        team={employees.data}
        onLeave={props.onLeave}
      />
      {pair.who}
      <CheckoutLines
        lines={props.lines}
        onQtyChange={props.onQtyChange}
        onPriceChange={props.onPriceChange}
        services={catalog.data?.services ?? []}
        onLines={props.onLines}
        canChangePrice={can(role, 'changePrice')}
        listPrice={limits.listPrice}
        travel={totals.travel}
      >
        <CheckoutTotals totals={totals} />
      </CheckoutLines>
      <CheckoutBenefits state={perks} lines={props.lines} onLines={props.onLines} />
      {needPriceReason ? (
        <TextField
          label={t('sale.priceReason')}
          hint={t('sale.reasonKept')}
          value={priceReason}
          onChangeText={setPriceReason}
          maxLength={200}
          testID="price-reason"
        />
      ) : null}
      <CheckoutExtras
        discount={discount}
        onDiscount={setDiscount}
        discountOf={totals.subtotal - totals.travel - totals.ownDiscount}
        discountHint={
          limits.discountNeedsPin ? t('sale.discountNeedsPin', { limit: limits.limit }) : undefined
        }
        tip={onlyPrepaid ? undefined : tip}
        onTip={setTip}
        tipShared={pair.names !== null}
        reason={needDiscountReason ? discountReason : undefined}
        onReason={setDiscountReason}
        limit={limits.limit}
        giftCards={!sellsGiftCard && (giftCard !== null || totals.due > 0)}
        giftCard={giftCard}
        onGiftCard={setGiftCard}
        giftCardApplied={totals.giftCard}
      >
        {pair.tip}
        {tipPerson.choice}
      </CheckoutExtras>
      {totals.due > 0 ? (
        <PaymentChoice
          method={method}
          onMethod={setMethod}
          split={split}
          onSplit={setSplit}
          due={totals.due}
          paymentOk={paymentOk}
        />
      ) : null}
      {totals.due > 0 && method === 'cash' ? <CashReceived due={totals.due} /> : null}
      {cash > 0 ? (
        <HomeCashNote
          amount={cash}
          stylist={props.home?.stylist ?? staff?.full_name ?? null}
          inDrawer={inDrawer}
          onInDrawer={role === 'staff' ? undefined : setInDrawer}
        />
      ) : null}
      {/* Nobody earns commission on packages and memberships: the note names a person only when someone does. */}
      <CheckoutNote
        method={method}
        split={split}
        due={totals.due}
        staff={pair.names ?? (staff && !onlyPrepaid ? staff.full_name : null)}
        stock={stock}
        cashStays={atHome && !inDrawer}
      />
      <CheckoutBar>
        {noCustomer ? (
          <Text variant="small" color="primaryText" testID="choose-customer">
            {t('prepaid.checkout.chooseCustomer', { context: branch.mode })}
          </Text>
        ) : null}
        {noGroomer || pair.asks ? (
          <Text variant="small" color="primaryText" testID="choose-groomer">
            {t('pets.sale.chooseGroomer')}
          </Text>
        ) : null}
        {tipPerson.missing ? (
          <Text variant="small" color="primaryText" testID="choose-tip-person">
            {t('errors.tip_person_required')}
          </Text>
        ) : null}
        {noPhone && props.customer ? <PhoneRequired customerId={props.customer.id} /> : null}
        <FormError
          error={create.error}
          values={errorValues(perks.benefits, (d) => dates.day(d, 'd MMM'))}
        />
        <View style={styles.due}>
          <View style={styles.flex}>
            <Text variant="small" color="textSecondary">
              {t('sale.amountDue')}
            </Text>
            <Text variant="h2" weight="bold" tabular testID="checkout-due">
              {formatMoney(totals.due)}
            </Text>
          </View>
          <Button
          size="md"
          label={t('sale.save')}
          disabled={
            !props.lines.length ||
            !paymentOk ||
            noCustomer ||
            noPhone ||
            noGroomer ||
            pair.asks ||
            pair.wrong ||
            tipPerson.missing ||
            !limits.reasonsOk(discountReason, priceReason)
          }
          loading={create.isPending}
          onPress={() => save()}
          testID="save-sale"
        />
        </View>
      </CheckoutBar>
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  section: { gap: spacing.sm },
  due: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
});
