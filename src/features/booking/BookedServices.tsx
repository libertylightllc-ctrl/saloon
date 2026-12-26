/** What was booked, on the customer's private link: each service with its price, its add-ons under it (Release 7). */
import { StyleSheet, View } from 'react-native';

import type { CurrencyCode } from '@/lib/currencies';
import { formatMoney } from '@/lib/money';
import { spacing } from '@/theme';
import { Text } from '@/ui';

import type { BookedService } from './api';

export function BookedServices({ services, currency }: { services: readonly BookedService[]; currency: CurrencyCode }) {
  return services.map((s) => (
    <View key={s.name}>
      <View style={styles.line}>
        <Text style={styles.flex}>{s.name}</Text>
        <Text tabular>{formatMoney(s.price_minor, currency)}</Text>
      </View>
      {(s.options ?? []).map((o) => (
        <View key={o.name} style={[styles.line, styles.under]} testID={`booked-add-on-${o.name}`}>
          <Text variant="small" color="textSecondary" style={styles.flex}>{o.name}</Text>
          <Text variant="small" color="textSecondary" tabular>{formatMoney(o.price_minor, currency)}</Text>
        </View>
      ))}
    </View>
  ));
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', gap: spacing.md },
  under: { paddingStart: spacing.md },
  flex: { flex: 1 },
});
