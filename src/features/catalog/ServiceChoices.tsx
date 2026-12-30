/**
 * Choosing services for a visit: one list everywhere (a booking, a walk-in, a pet, the public booking page). The services
 * are in their category groups, those without a category last, with a search box once the list is long. What is chosen but
 * not in the search's result stays on top, so it can still be taken off.
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { groupServices, OTHER, type PickCategory } from '@/features/prepaid/catalog/pickerGroups';
import type { CurrencyCode } from '@/lib/currencies';
import { formatMoney, type Minor } from '@/lib/money';
import { spacing, useTheme } from '@/theme';
import { Chip, Icon, Text, TextField } from '@/ui';

export interface ChoiceService {
  id: string;
  name: string;
  category_id: string | null;
  /** As it costs for this visit: the place, the pet's size and coat already counted. */
  price: Minor;
  minutes?: number | null;
  /** Release 7: people have different prices and nobody is chosen yet: "From AED 50". */
  from?: boolean;
}

/** From this many services on there is a search box. */
export const SEARCH_FROM = 9;

export interface ServiceChoicesProps {
  services: readonly ChoiceService[];
  categories: readonly PickCategory[];
  picked: readonly string[];
  onToggle: (id: string) => void;
  /** Chips in the salon's own forms; rows with a tick and the minutes on the public page. */
  look?: 'chips' | 'rows';
  currency?: CurrencyCode;
  /** A service's testID is this and its name: "pick-service-Haircut". The search box is "pick-service-search". */
  testID: string;
}

export function ServiceChoices({ services, categories, picked, onToggle, look = 'chips', currency, testID }: ServiceChoicesProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [query, setQuery] = useState('');
  const long = services.length >= SEARCH_FROM;
  const groups = groupServices(services, categories, long ? query : '');
  const shown = new Set(groups.flatMap((g) => g.services.map((s) => s.id)));
  const hidden = services.filter((s) => picked.includes(s.id) && !shown.has(s.id));
  const one = (s: ChoiceService) => {
    const on = picked.includes(s.id);
    const props = { on, onPress: () => onToggle(s.id), testID: `${testID}-${s.name}` };
    return look === 'rows' ? (
      <ServiceRow key={s.id} service={s} currency={currency} {...props} />
    ) : (
      <Chip key={s.id} label={`${s.name} · ${s.from ? t('addOns.from', { amount: formatMoney(s.price, currency) }) : formatMoney(s.price, currency)}`} selected={on} onPress={props.onPress} testID={props.testID} />
    );
  };
  const body = look === 'rows' ? styles.rows : styles.chips;
  return (
    <View style={styles.list}>
      {long ? (
        <TextField
          value={query}
          onChangeText={setQuery}
          placeholder={t('picker.search')}
          accessibilityLabel={t('picker.search')}
          start={<Icon name="search" size={18} color={theme.colors.textSecondary} />}
          testID={`${testID}-search`}
        />
      ) : null}
      {hidden.length ? <View style={body}>{hidden.map(one)}</View> : null}
      {services.length > 0 && groups.length === 0 ? (
        <Text color="textSecondary" testID={`${testID}-no-match`}>
          {t('picker.noMatch', { text: query.trim() })}
        </Text>
      ) : null}
      {groups.map((g) => (
        <View key={g.key} style={styles.group}>
          {g.key === OTHER && groups.length === 1 ? null : (
            <Text variant="small" weight="semibold" color="textSecondary" accessibilityRole="header">
              {g.name ?? t('picker.other')}
            </Text>
          )}
          <View style={body}>{g.services.map(one)}</View>
        </View>
      ))}
    </View>
  );
}

function ServiceRow({ service: s, currency, on, onPress, testID }: { service: ChoiceService; currency?: CurrencyCode; on: boolean; onPress: () => void; testID: string }) {
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <Pressable
      role="checkbox"
      aria-checked={on}
      onPress={onPress}
      testID={testID}
      style={[
        styles.service,
        // White like every other card; the box beside it has a line that can be seen (owner, 30 Dec 2026).
        { borderColor: on ? theme.colors.primary500 : theme.colors.border, borderRadius: theme.radius.md, backgroundColor: on ? theme.colors.primary50 : theme.colors.surface },
      ]}
    >
      <View style={styles.flex}>
        <Text weight="semibold">{s.name}</Text>
        {s.minutes ? (
          <Text variant="small" color="textSecondary">
            {t('booking.minutes', { count: s.minutes })}
          </Text>
        ) : null}
      </View>
      <Text weight="semibold" tabular>
        {s.from ? t('addOns.from', { amount: formatMoney(s.price, currency) }) : formatMoney(s.price, currency)}
      </Text>
      <View
        style={[
          styles.tick,
          { borderColor: on ? theme.colors.primary500 : theme.colors.textSecondary, borderRadius: theme.radius.sm },
          on && { backgroundColor: theme.colors.primaryAction },
        ]}
        testID={`tick-${testID}`}
      >
        {on ? <Icon name="check" size={14} color={theme.colors.onAccent} strokeWidth={2.6} /> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.lg },
  group: { gap: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  rows: { gap: spacing.sm },
  service: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderWidth: 1 },
  flex: { flex: 1, gap: 2 },
  tick: { width: 22, height: 22, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
});
