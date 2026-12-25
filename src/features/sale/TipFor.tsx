/** Who the tip of a shared pet service is for (Release 6B): the groomer, the bather, or both with the bather's part. */
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { formatMoney, type Minor } from '@/lib/money';
import { spacing } from '@/theme';
import { Chip, MoneyInput, Text } from '@/ui';

import { halfTip, tipPartOk, type TipChoice, type TipPair } from './pairLines';

export function TipFor({ tip, pairs, choice, nameOf, onChange }: {
  tip: Minor;
  pairs: readonly TipPair[];
  choice: TipChoice;
  nameOf: (id: string) => string;
  onChange: (choice: TipChoice) => void;
}) {
  const { t } = useTranslation();
  const people = [...new Set(pairs.flatMap((p) => [p.groomerId, p.batherId]))];
  const part = choice.kind === 'split' ? (choice.batherMinor ?? halfTip(tip)) : 0;
  return (
    <View style={styles.stack} testID="tip-for">
      <Text variant="bodyStrong">{t('pets.tip.for')}</Text>
      <View style={styles.wrap}>
        {people.map((id) => (
          <Chip key={id} label={nameOf(id)} selected={choice.kind === 'person' && choice.id === id} onPress={() => onChange({ kind: 'person', id })} testID={`tip-for-${nameOf(id)}`} />
        ))}
        {pairs.map((p) => {
          const both = { bather: nameOf(p.batherId), groomer: nameOf(p.groomerId) };
          return (
            <Chip
              key={`${p.batherId}-${p.groomerId}`}
              label={pairs.length > 1 ? t('pets.tip.splitBetween', both) : t('pets.tip.split')}
              selected={choice.kind === 'split' && choice.batherId === p.batherId && choice.groomerId === p.groomerId}
              onPress={() => onChange({ kind: 'split', ...p, batherMinor: null })}
              testID="tip-split"
            />
          );
        })}
      </View>
      {choice.kind === 'split' ? (
        <>
          <MoneyInput label={t('pets.tip.part', { name: nameOf(choice.batherId) })} value={part} onChange={(batherMinor) => onChange({ ...choice, batherMinor: batherMinor ?? 0 })} testID="tip-bather-part" />
          <Text variant="small" color={tipPartOk(choice, tip) ? 'textSecondary' : 'primaryText'} testID="tip-rest">
            {tipPartOk(choice, tip) ? t('pets.tip.rest', { name: nameOf(choice.groomerId), amount: formatMoney(tip - part) }) : t('pets.tip.tooMuch', { amount: formatMoney(tip) })}
          </Text>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.sm },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
