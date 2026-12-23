/** A customer's addresses for home visits, on their page (the front desk): add, change and remove. */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { spacing } from '@/theme';
import {
  BottomSheet,
  Button,
  Card,
  FormError,
  IconButton,
  SectionHeader,
  Text,
  useToast,
} from '@/ui';

import {
  AddressForm,
  draftInput,
  draftReady,
  EMPTY_ADDRESS,
  type AddressDraft,
} from './AddressForm';
import { addressText } from './address';
import {
  useAddresses,
  useHomeSettings,
  useRemoveAddress,
  useSaveAddress,
  type SavedAddress,
} from './api';
import { PinPicker } from './map/PinPicker';
import { mapStart } from './map/start';

export function CustomerAddresses({ customerId }: { customerId: string }) {
  const { t } = useTranslation();
  const { business } = useWorkspace();
  const settings = useHomeSettings();
  const list = useAddresses(business.id, customerId);
  const [open, setOpen] = useState<SavedAddress | 'new' | null>(null);
  const rows = list.data ?? [];
  // Nothing about addresses for a salon that never does home visits.
  if (!settings.ready && rows.length === 0) return null;
  return (
    <View style={styles.stack} testID="customer-addresses">
      <SectionHeader
        title={t('homeVisits.address.list')}
        actionLabel={settings.ready ? t('common.add') : undefined}
        onAction={settings.ready ? () => setOpen('new') : undefined}
      />
      {rows.length === 0 ? (
        <Text color="textSecondary">{t('homeVisits.address.none')}</Text>
      ) : (
        <Card variant="outlined" style={styles.card}>
          {rows.map((a) => (
            <View key={a.id} style={styles.row}>
              <View style={styles.flex}>
                <Text>{addressText(a)}</Text>
                {a.note ? (
                  <Text variant="small" color="textSecondary">
                    {a.note}
                  </Text>
                ) : null}
              </View>
              <IconButton
                icon="pencil"
                variant="plain"
                accessibilityLabel={t('homeVisits.address.edit')}
                onPress={() => setOpen(a)}
                testID={`address-edit-${a.id}`}
              />
            </View>
          ))}
        </Card>
      )}
      <BottomSheet
        open={open !== null}
        onClose={() => setOpen(null)}
        title={t(open === 'new' ? 'homeVisits.address.new' : 'homeVisits.address.edit')}
        snapPoints={['92%']}
      >
        {open ? (
          <AddressSheet
            key={open === 'new' ? 'new' : open.id}
            customerId={customerId}
            saved={open === 'new' ? null : open}
            onDone={() => setOpen(null)}
          />
        ) : null}
      </BottomSheet>
    </View>
  );
}

function AddressSheet({
  customerId,
  saved,
  onDone,
}: {
  customerId: string;
  saved: SavedAddress | null;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const { business, branch } = useWorkspace();
  const settings = useHomeSettings();
  const save = useSaveAddress(branch.id, business.id);
  const remove = useRemoveAddress(branch.id, business.id);
  const [tried, setTried] = useState(false);
  const [draft, setDraft] = useState<AddressDraft>(
    saved
      ? {
          lines: saved.lines,
          note: saved.note ?? '',
          pin:
            saved.lat === null || saved.lng === null
              ? null
              : { lat: Number(saved.lat), lng: Number(saved.lng) },
        }
      : EMPTY_ADDRESS,
  );
  const country = saved?.country_code ?? business.country_code;
  const start = mapStart(business.country_code, business.timezone);
  const done = (message: string) => () => {
    toast(message);
    onDone();
  };
  return (
    <>
      <AddressForm country={country} value={draft} onChange={setDraft} showMissing={tried}>
        <PinPicker
          value={draft.pin}
          onChange={(pin) => setDraft((d) => ({ ...d, pin }))}
          center={draft.pin ?? settings.pin ?? start.center}
          zoom={draft.pin ? 15 : settings.pin ? 11 : start.zoom}
          salon={settings.pin}
          label={t('homeVisits.address.pin')}
          hint={t('homeVisits.address.pinHintStaff')}
          testID="address-pin"
        />
      </AddressForm>
      <FormError error={save.error ?? remove.error} />
      <Button
        label={t('common.save')}
        loading={save.isPending}
        onPress={() => {
          setTried(true);
          if (!draftReady(country, draft)) return;
          save.mutate(
            {
              customer_id: customerId,
              ...(saved ? { id: saved.id } : {}),
              ...draftInput(country, draft),
              label: saved?.label ?? null,
            },
            { onSuccess: done(t('homeVisits.address.saved')) },
          );
        }}
        testID="address-save"
      />
      {saved ? (
        <Button
          label={t('homeVisits.address.remove')}
          variant="ghost"
          loading={remove.isPending}
          onPress={() =>
            remove.mutate(saved.id, { onSuccess: done(t('homeVisits.address.removed')) })
          }
          testID="address-remove"
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.md },
  card: { gap: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1, gap: 2 },
});
