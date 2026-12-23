/**
 * How long new gift cards last (the owner's choice of 23 Dec 2026): never ending unless the owner picks a number of
 * months, for cards sold after that. The screen says to check the local law first.
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { ValidityField } from '@/features/prepaid/catalog/ValidityField';
import { can } from '@/lib/permissions';
import { spacing } from '@/theme';
import { BottomSheet, Button, Card, FormError, Text, useToast } from '@/ui';

import { useGiftCardMonths, useSetGiftCardMonths } from './api';

export function GiftCardLasts() {
  const { t } = useTranslation();
  const { business, role } = useWorkspace();
  const owner = can(role, 'managePrepaid');
  const months = useGiftCardMonths(business.id, owner);
  const [open, setOpen] = useState(false);
  if (!owner || months.data === undefined) return null;
  return (
    <Card variant="outlined" style={styles.card} testID="gift-card-lasts">
      <Text variant="small" color="textSecondary">
        {months.data === null
          ? t('giftCards.lastsForever')
          : t('giftCards.lastsNow', { count: months.data })}
      </Text>
      <View style={styles.row}>
        <Button
          label={t('common.edit')}
          size="sm"
          variant="secondary"
          onPress={() => setOpen(true)}
          testID="gift-card-lasts-edit"
        />
      </View>
      <BottomSheet open={open} onClose={() => setOpen(false)} title={t('giftCards.lasts')}>
        {open ? <Form months={months.data} onDone={() => setOpen(false)} /> : null}
      </BottomSheet>
    </Card>
  );
}

function Form({ months, onDone }: { months: number | null; onDone: () => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const { business } = useWorkspace();
  const save = useSetGiftCardMonths(business.id);
  const [value, setValue] = useState(months);
  const [wrong, setWrong] = useState(false);
  return (
    <View style={styles.form}>
      <Text>{t('giftCards.lastsHint')}</Text>
      <ValidityField value={value} onChange={setValue} onWrong={setWrong} testID="gift-card-months" />
      <FormError error={save.error} />
      <Button
        label={t('common.save')}
        disabled={wrong || value === 0 || value === months}
        loading={save.isPending}
        onPress={() =>
          save.mutate(value, {
            onSuccess: () => {
              toast(t('compliance.saved'));
              onDone();
            },
          })
        }
        testID="gift-card-lasts-save"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.sm },
  row: { flexDirection: 'row' },
  form: { gap: spacing.md },
});
