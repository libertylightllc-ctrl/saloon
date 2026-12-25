/** Checkout: who the tip is for, for every salon. A bather and a groomer who share a service choose in TipFor instead. */
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { Employee } from '@/features/queue/api';
import type { SaleInput } from '@/features/sales/api';
import type { Minor } from '@/lib/money';
import { spacing } from '@/theme';
import { Chip, Text } from '@/ui';

import type { BasketLine } from './basket';
import { tipPersonInput, usualTipPerson } from './tipPerson';

export function useTipPerson(p: {
  tip: Minor;
  lines: readonly BasketLine[];
  employeeId: string | null;
  people: readonly Pick<Employee, 'id' | 'full_name'>[];
  /** A stylist's own phone: the tip is theirs. */
  own: string | null;
  /** The tip of a shared pet service has its own choice. */
  shared: boolean;
}): { choice: ReactNode; payload: Pick<SaleInput, 'tip_employee_id' | 'tip_named'>; missing: boolean; reset: () => void } {
  const { t } = useTranslation();
  const [chosen, setChosen] = useState<string | null>(null);
  const reset = () => setChosen(null);
  if (p.shared) return { choice: null, payload: p.tip > 0 ? { tip_named: true } : {}, missing: false, reset };
  const known = (id: string | null) => (p.people.some((x) => x.id === id) ? id : null);
  const usual = p.own ?? known(usualTipPerson(p.lines, p.employeeId));
  const who = p.own ?? known(chosen) ?? usual;
  const missing = p.tip > 0 && !who && p.people.length > 0;
  // Whoever did the service first, then the rest of the team.
  const people = [...p.people].sort((a, b) => Number(b.id === usual) - Number(a.id === usual));
  const own = p.own ? p.people.find((x) => x.id === p.own)?.full_name : null;
  return {
    choice:
      p.tip <= 0 || !people.length ? null : own ? (
        <Text color="textSecondary" testID="tip-person-own">
          {t('pets.tip.goesTo', { who: own })}
        </Text>
      ) : (
        <View style={styles.stack} testID="tip-person">
          <Text variant="bodyStrong">{t('pets.tip.for')}</Text>
          <View style={styles.wrap}>
            {people.map((x) => (
              <Chip key={x.id} label={x.full_name} selected={x.id === who} onPress={() => setChosen(x.id)} testID={`tip-person-${x.full_name}`} />
            ))}
          </View>
        </View>
      ),
    payload: tipPersonInput(p.tip, who, p.people.length),
    missing,
    reset,
  };
}

const styles = StyleSheet.create({
  stack: { gap: spacing.sm },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
