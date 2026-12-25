/** Bather And Groomer (Release 6B) on a pet service: the bath's part of the time and of the price, with an example. */
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { BATH_MAX, BATH_MIN, bathMinutes, bathPartOk, bathShare, USUAL_BATH_PART, type BathPart } from '@/features/pets/bathPart';
import { WholeField } from '@/features/prepaid/fields';
import { formatMoney, type Minor } from '@/lib/money';
import { spacing } from '@/theme';
import { Card, SwitchRow, Text } from '@/ui';

const bps = (percent: number | null) => (percent === null ? null : percent * 100);
const percent = (part: number | null) => (part === null ? null : Math.round(part / 100));

export function BathPartFields({ value, onChange, price, minutes, showMissing }: {
  value: BathPart | null;
  onChange: (value: BathPart | null) => void;
  /** The service's own price and time: the example uses them. */
  price: Minor | undefined;
  minutes: number;
  showMissing: boolean;
}) {
  const { t } = useTranslation();
  const time = minutes >= 10 ? minutes : 90;
  const amount = price ? price : 20_000;
  const bath = value?.time ? bathMinutes([{ minutes: time, bps: value.time }]) : null;
  const share = value?.price ? bathShare(amount, value.price) : null;
  const line = (n: number, money: Minor) => t('queue.summaryLine', { minutes: n, amount: formatMoney(money) });
  return (
    <View style={styles.stack}>
      <SwitchRow
        label={t('pets.pair.title')}
        hint={t('pets.pair.hint')}
        value={value !== null}
        onChange={(on) => onChange(on ? USUAL_BATH_PART : null)}
        testID="service-bath-part"
      />
      {value ? (
        <>
          <View style={styles.pair}>
            <View style={styles.flex}>
              <WholeField label={t('pets.pair.timePart')} value={percent(value.time)} min={BATH_MIN} max={BATH_MAX} onChange={(v) => onChange({ ...value, time: bps(v) })} testID="bath-time-part" />
            </View>
            <View style={styles.flex}>
              <WholeField label={t('pets.pair.pricePart')} value={percent(value.price)} min={BATH_MIN} max={BATH_MAX} onChange={(v) => onChange({ ...value, price: bps(v) })} testID="bath-price-part" />
            </View>
          </View>
          {showMissing && !bathPartOk(value) ? (
            <Text variant="small" color="primaryText" accessibilityLiveRegion="polite">
              {t('pets.pair.both')}
            </Text>
          ) : null}
          {bath !== null && share !== null ? (
            <Card variant="tinted" style={styles.example} testID="bath-example">
              <Text variant="bodyStrong">{t('pets.pair.example', { what: line(time, amount) })}</Text>
              <Text>{`${t('pets.pair.bath')}: ${line(bath, share)}`}</Text>
              <Text>{`${t('pets.pair.groom')}: ${line(time - bath, amount - share)}`}</Text>
              <Text variant="small" color="textSecondary">
                {t('pets.pair.exampleHint')}
              </Text>
            </Card>
          ) : null}
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.md },
  // Inputs line up even when one label takes two lines.
  pair: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.md },
  flex: { flex: 1, minWidth: 0 },
  example: { gap: spacing.xs, alignItems: 'stretch' },
});
