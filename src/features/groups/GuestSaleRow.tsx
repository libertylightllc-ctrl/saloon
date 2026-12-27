/** Paying for a group (Release 7 A-2): one bill for the guests who are here or a bill for each, and who the next service is for. */
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { saleForOf, type SalePet, type usePetSale } from '@/features/pets/petSale';
import { spacing } from '@/theme';
import { Chip, SwitchRow, Text } from '@/ui';

export function GuestSaleRow({ state, guest, onGuest }: { state: ReturnType<typeof usePetSale>; guest: SalePet | null; onGuest: (guest: SalePet) => void }) {
  const { t } = useTranslation();
  if (!state.others.length) return null;
  const guests = state.visits.map((a) => saleForOf(a, state.visits.length > 1));
  return (
    <View style={styles.stack} testID="sale-guests">
      <SwitchRow
        label={t('groups.bill')}
        hint={t('groups.billHint', { names: state.others.map((a) => a.customer_name).filter(Boolean).join(', ') })}
        value={!state.alone}
        onChange={(v) => state.setAlone(!v)}
        testID="sale-one-bill"
      />
      {guests.length > 1 ? (
        <>
          <Text variant="bodyStrong">{t('groups.saleFor')}</Text>
          <View style={styles.wrap}>
            {guests.map((g) => (
              <Chip key={g.key} label={g.name ?? t('queue.guest')} selected={guest?.key === g.key} onPress={() => onGuest(g)} testID={`sale-guest-${g.name}`} />
            ))}
          </View>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.sm },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
