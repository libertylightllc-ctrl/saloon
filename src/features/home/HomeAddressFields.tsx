/**
 * Where a home visit goes, for staff: one of the customer's saved addresses or a new one, the distance and the travel fee
 * (worked out from the pin; the front desk may type another), and the minutes of travel each way. Used when booking and
 * when the address of a booked visit changes.
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { WholeField } from '@/features/prepaid/fields';
import { formatMoney, type Minor } from '@/lib/money';
import { can } from '@/lib/permissions';
import { spacing } from '@/theme';
import { Card, CheckRow, Chip, MoneyInput, Text } from '@/ui';

import {
  AddressForm,
  draftInput,
  draftReady,
  EMPTY_ADDRESS,
  type AddressDraft,
} from './AddressForm';
import { addressText } from './address';
import { useAddresses, useAreas, useHomeSettings, type HomeBookingInput } from './api';
import { homeQuote } from './homeBooking';
import { PinPicker } from './map/PinPicker';
import { mapStart } from './map/start';
import { useHomeText } from './useHomeText';

export interface HomeChoice {
  /** A saved address, or null for the one typed here. */
  addressId: string | null;
  draft: AddressDraft;
  save: boolean;
  fee: Minor | null;
  travelMin: number | null;
}

/** The choices, what they come to, and what the database is sent. `ready`: nothing is missing any more. */
export function useHomeChoice(
  customerId: string | null,
  prices: readonly Minor[],
  enabled: boolean,
) {
  const { business, branch, role } = useWorkspace();
  const settings = useHomeSettings();
  const areas = useAreas(branch.id, enabled);
  const readsAddresses = can(role, 'manageCustomers');
  const saved = useAddresses(business.id, customerId, enabled && readsAddresses);
  const country = business.country_code;
  const [choice, setChoice] = useState<HomeChoice>({
    addressId: null,
    draft: EMPTY_ADDRESS,
    save: true,
    fee: null,
    travelMin: settings.travelMin,
  });
  const [typing, setTyping] = useState(false);
  const list = saved.data ?? [];
  // The customer's first address until another is picked or typed.
  const picked = typing ? null : (list.find((a) => a.id === choice.addressId) ?? list[0] ?? null);
  const pin = picked
    ? picked.lat !== null && picked.lng !== null
      ? { lat: Number(picked.lat), lng: Number(picked.lng) }
      : null
    : choice.draft.pin;
  // A stylist can't type a fee; the database refuses it too.
  const mayTypeFee = role !== 'staff';
  const quote = homeQuote({
    salon: settings.pin,
    areas: areas.data ?? [],
    pin,
    prices,
    typed: mayTypeFee ? choice.fee : null,
  });
  const complete = Boolean(picked) || draftReady(country, choice.draft);
  const input: HomeBookingInput = {
    ...(picked
      ? { address_id: picked.id }
      : {
          address: {
            ...draftInput(country, choice.draft),
            save: Boolean(customerId) && choice.save,
          },
        }),
    ...(mayTypeFee && choice.fee !== null ? { fee_minor: choice.fee } : {}),
    travel_min: choice.travelMin ?? settings.travelMin,
  };
  return {
    country,
    settings,
    areas: areas.data ?? [],
    saved: list,
    picked,
    choice,
    set: (patch: Partial<HomeChoice>) => setChoice((c) => ({ ...c, ...patch })),
    pick: (id: string | null) => {
      setTyping(id === null);
      setChoice((c) => ({ ...c, addressId: id, fee: null }));
    },
    pin,
    mayTypeFee,
    customer: customerId,
    quote,
    input,
    travelMin: choice.travelMin ?? settings.travelMin,
    ready: complete && quote.fee !== null && quote.below === null && choice.travelMin !== null,
  };
}
export type HomeChoiceState = ReturnType<typeof useHomeChoice>;

export function HomeAddressFields({
  state,
  withTravel = true,
}: {
  state: HomeChoiceState;
  /** The minutes of travel: only when booking (a change of address keeps them). */
  withTravel?: boolean;
}) {
  const { t } = useTranslation();
  const { business } = useWorkspace();
  const text = useHomeText(business.country_code);
  const { choice, set, quote, picked, settings } = state;
  const start = mapStart(business.country_code, business.timezone);
  return (
    <View style={styles.stack} testID="home-address">
      {state.saved.length ? (
        <View style={styles.wrap}>
          {state.saved.map((a) => (
            <Chip
              key={a.id}
              icon="home"
              label={addressText(a)}
              selected={picked?.id === a.id}
              onPress={() => state.pick(a.id)}
              testID={`home-saved-${a.id}`}
            />
          ))}
          <Chip
            icon="plus"
            label={t('homeVisits.address.new')}
            selected={!picked}
            onPress={() => state.pick(null)}
            testID="home-new-address"
          />
        </View>
      ) : null}
      {picked ? null : (
        <AddressForm
          country={state.country}
          value={choice.draft}
          onChange={(draft) => set({ draft })}
          testID="home-address-form"
        >
          <PinPicker
            value={choice.draft.pin}
            onChange={(pin) => set({ draft: { ...choice.draft, pin } })}
            center={settings.pin ?? start.center}
            zoom={settings.pin ? 11 : start.zoom}
            salon={settings.pin}
            areas={state.areas.filter((a) => a.active)}
            label={t('homeVisits.address.pin')}
            hint={t('homeVisits.address.pinHintStaff')}
            testID="home-address-pin"
          />
        </AddressForm>
      )}
      {!picked && state.customer ? (
        <CheckRow
          label={t('homeVisits.address.save')}
          value={choice.save}
          onChange={(save) => set({ save })}
          testID="home-address-save"
        />
      ) : null}
      <Card variant="tinted" style={styles.quote} testID="home-quote">
        <Text variant="bodyStrong">
          {quote.fee === null
            ? t('homeVisits.quote.noFee')
            : `${t('homeVisits.travelFee')}: ${formatMoney(quote.fee)}`}
        </Text>
        <Text variant="small" color="textSecondary">
          {[
            quote.area ?? (state.pin ? t('homeVisits.quote.outside') : t('homeVisits.quote.noPin')),
            quote.distance === null
              ? null
              : t('homeVisits.quote.distance', { distance: text.distance(quote.distance) }),
          ]
            .filter(Boolean)
            .join(' · ')}
        </Text>
        {quote.below !== null ? (
          <Text variant="small" color="primaryText" testID="home-below">
            {t(state.mayTypeFee ? 'homeVisits.quote.belowStaff' : 'homeVisits.quote.below', {
              amount: formatMoney(quote.below),
            })}
          </Text>
        ) : null}
      </Card>
      {state.mayTypeFee ? (
        <MoneyInput
          label={t('homeVisits.quote.typeFee')}
          hint={t('homeVisits.quote.typeFeeHint')}
          value={choice.fee}
          onChange={(fee) => set({ fee })}
          testID="home-fee"
        />
      ) : null}
      {withTravel ? (
        <WholeField
          label={t('homeVisits.quote.travelMin')}
          hint={t('homeVisits.quote.travelMinHint')}
          value={choice.travelMin}
          max={240}
          onChange={(travelMin) => set({ travelMin })}
          testID="home-travel"
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.md },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  quote: { gap: spacing.xs },
});
