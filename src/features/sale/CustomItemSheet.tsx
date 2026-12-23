import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useLocked } from '@/features/plan/locks';
import type { Minor } from '@/lib/money';
import { BottomSheet, Button, MoneyInput, SegmentTabs, TextField } from '@/ui';

import type { BasketLine } from './basket';

/** What a line typed at the till is: a service, a product (taxed as goods) or a gift card sold (no tax). */
export type CustomKind = 'service' | 'product' | 'gift_card';
const NO_NAMES = { from: '', to: '', message: '' };
const KINDS: CustomKind[] = ['service', 'product', 'gift_card'];

/**
 * A one-off line: name + price (e.g. "Hot towel add-on"), or a gift card for an amount. `startKind`: the kind it opens
 * on (the Gift Cards page's Sell Gift Card opens it on the gift card).
 */
export function CustomItemSheet({
  open,
  onClose,
  onAdd,
  startKind = 'service',
}: {
  open: boolean;
  onClose: () => void;
  onAdd: (name: string, priceMinor: Minor, kind: CustomKind, gift?: BasketLine['gift']) => void;
  startKind?: CustomKind;
}) {
  const { t } = useTranslation();
  const locked = useLocked()('gift_cards');
  const [picked, setKind] = useState<CustomKind>(startKind);
  // Selling a gift card is not in Starter.
  const kind = locked && picked === 'gift_card' ? 'service' : picked;
  // Each time it opens, on the kind asked for (state adjusted during render, no effect round-trip).
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setKind(startKind);
  }
  const [name, setName] = useState('');
  const [price, setPrice] = useState<Minor | null>(null);
  const [names, setNames] = useState(NO_NAMES);
  const gift = kind === 'gift_card';
  const named = Object.values(names).some((v) => v.trim());
  const valid =
    (gift || name.trim().length > 0) && price !== null && (gift ? price > 0 : price >= 0);
  return (
    <BottomSheet open={open} onClose={onClose} title={t('sale.customItem')}>
      <SegmentTabs<CustomKind>
        items={KINDS.filter((k) => k !== 'gift_card' || !locked).map((key) => ({ key, label: t(`sale.customKinds.${key}`) }))}
        value={kind}
        onChange={setKind}
        testID="custom-kind"
      />
      {gift ? null : (
        <TextField
          label={t('sale.customName')}
          value={name}
          onChangeText={setName}
          testID="custom-name"
        />
      )}
      <MoneyInput
        label={gift ? t('giftCard.amount') : t('sale.customPrice')}
        hint={gift ? t('giftCard.sellHint') : undefined}
        value={price}
        onChange={setPrice}
        testID="custom-price"
      />
      {gift ? (
        <>
          <TextField
            label={t('giftCard.fromName')}
            value={names.from}
            onChangeText={(from) => setNames((n) => ({ ...n, from }))}
            maxLength={60}
            testID="gift-from-name"
          />
          <TextField
            label={t('giftCard.toName')}
            value={names.to}
            onChangeText={(to) => setNames((n) => ({ ...n, to }))}
            maxLength={60}
            testID="gift-to-name"
          />
          <TextField
            label={t('giftCard.message')}
            hint={t('giftCard.namesHint')}
            value={names.message}
            onChangeText={(message) => setNames((n) => ({ ...n, message }))}
            maxLength={200}
            multiline
            testID="gift-message-text"
          />
        </>
      ) : null}
      <Button
        label={t('sale.addToBasket')}
        disabled={!valid}
        onPress={() => {
          onAdd(
            gift ? t('giftCard.name') : name.trim(),
            price ?? 0,
            kind,
            gift && named
              ? { from: names.from.trim(), to: names.to.trim(), message: names.message.trim() }
              : undefined,
          );
          setNames(NO_NAMES);
          setName('');
          setPrice(null);
          setKind('service');
          onClose();
        }}
        testID="custom-add"
      />
    </BottomSheet>
  );
}
