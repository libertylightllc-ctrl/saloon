/** The add-ons of the chosen services: each group with its choices, what they cost and how long they take. */
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { CurrencyCode } from '@/lib/currencies';
import { formatMoney } from '@/lib/money';
import { spacing } from '@/theme';
import { Chip, Text } from '@/ui';

import { toggleAddOn, type AddOn, type WithAddOns } from './addOns';

/** "Long · +AED 20.00 · +15 min"; a free one that takes no time is only its name. */
export function useAddOnLabel(currency?: CurrencyCode) {
  const { t } = useTranslation();
  return (o: Pick<AddOn, 'name' | 'price_minor' | 'minutes'>) =>
    // The mark keeps "+30" in this order in Arabic and Urdu, where it would read "30+".
    [o.name, o.price_minor ? `+${formatMoney(o.price_minor, currency)}` : null, o.minutes ? `\u200E+${t('common.minutes', { n: o.minutes })}` : null].filter(Boolean).join(' · ');
}

export function AddOnPicker({
  services,
  picked,
  onChange,
  onToggle,
  currency,
  ask = false,
  testID = 'add-on',
}: {
  /** The chosen services; those without add-ons show nothing. */
  services: readonly WithAddOns[];
  picked: readonly string[];
  onChange?: (ids: string[]) => void;
  /** Instead of `onChange`: which one was tapped (checkout, where a booked one keeps its price). */
  onToggle?: (id: string) => void;
  currency?: CurrencyCode;
  /** The booking page: a group that must be answered says so. */
  ask?: boolean;
  testID?: string;
}) {
  const { t } = useTranslation();
  const label = useAddOnLabel(currency);
  const groups = services.flatMap((s) => (s.options ?? []).map((g) => ({ ...g, service: s.name })));
  if (!groups.length) return null;
  return (
    <View style={styles.list} testID={`${testID}s`}>
      {groups.map((g) => (
        <View key={g.id} style={styles.group}>
          <Text weight="semibold">{`${g.service} · ${g.name}`}</Text>
          <Text variant="small" color="textSecondary">
            {t(g.pick === 'any' ? 'addOns.chooseAny' : ask && g.required ? 'addOns.chooseOne' : 'addOns.chooseOneOptional')}
          </Text>
          <View style={styles.chips}>
            {g.items.map((o) => (
              <Chip
                key={o.id}
                label={label(o)}
                selected={picked.includes(o.id)}
                onPress={() => (onToggle ? onToggle(o.id) : onChange?.(toggleAddOn(services, picked, o.id)))}
                testID={`${testID}-${o.name}`}
              />
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.lg },
  group: { gap: spacing.xs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, paddingTop: spacing.xs },
});
