/**
 * Add or change a service area: a circle around the salon or a shape drawn on the map, the travel fee (one amount, or
 * for each km or mile), and the smallest order.
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { Choice, Field } from '@/features/leave/parts';
import { formatMoney } from '@/lib/money';
import { spacing } from '@/theme';
import {
  BottomSheet,
  Button,
  FormError,
  MoneyInput,
  SwitchRow,
  Text,
  TextField,
  useToast,
} from '@/ui';

import { useDeleteArea, useSaveArea } from './api';
import { areaInput, drawnShape, radiusMetres, type AreaDraft } from './areaDraft';
import { feeFor, METRES_IN_MILE, type FeeKind, type Pin } from './geo';
import { MAP_AVAILABLE, MapView } from './map/MapView';
import { useHomeText } from './useHomeText';

export function AreaSheet({
  draft,
  salon,
  onClose,
}: {
  draft: AreaDraft | null;
  salon: Pin;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  return (
    <BottomSheet
      open={draft !== null}
      onClose={onClose}
      title={t(draft?.id ? 'homeVisits.areas.edit' : 'homeVisits.areas.add')}
    >
      {draft ? <AreaForm initial={draft} salon={salon} onDone={onClose} /> : null}
    </BottomSheet>
  );
}

function AreaForm({
  initial,
  salon,
  onDone,
}: {
  initial: AreaDraft;
  salon: Pin;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const { business, branch } = useWorkspace();
  const { miles, distance } = useHomeText(business.country_code);
  const save = useSaveArea(branch.id);
  const remove = useDeleteArea(branch.id);
  const [d, setD] = useState(initial);
  const [removing, setRemoving] = useState(false);
  const set = (patch: Partial<AreaDraft>) => setD((now) => ({ ...now, ...patch }));
  const input = areaInput(d, miles);
  const perUnit: FeeKind = miles ? 'per_mile' : 'per_km';
  // An area made with the other unit keeps it as a choice.
  const kinds: FeeKind[] = [
    ...new Set<FeeKind>(['fixed', perUnit, ...(initial.id ? [initial.fee_kind] : [])]),
  ];
  const drawn = d.shape === 'drawn';
  const example = 5 * (d.fee_kind === 'per_mile' ? METRES_IN_MILE : 1000);

  return (
    <View style={styles.stack} testID="area-form">
      <TextField
        label={t('homeVisits.areas.name')}
        placeholder={t('homeVisits.areas.namePlaceholder')}
        value={d.name}
        onChangeText={(name) => set({ name })}
        maxLength={60}
        testID="area-name"
      />
      {/* A drawn shape needs the map; in the phone apps the area is a circle. */}
      {MAP_AVAILABLE || drawn ? (
        <Field label={t('homeVisits.areas.shape')}>
          <Choice
            options={[
              { key: 'radius' as const, label: t('homeVisits.areas.radius') },
              { key: 'drawn' as const, label: t('homeVisits.areas.drawn') },
            ]}
            value={d.shape}
            onChange={(shape) => set({ shape })}
            testID="area-shape"
          />
        </Field>
      ) : null}
      {drawn ? (
        <Text variant="small" color="textSecondary">
          {t('homeVisits.areas.drawHint')}
        </Text>
      ) : (
        <TextField
          label={t(miles ? 'homeVisits.areas.sizeMiles' : 'homeVisits.areas.sizeKm')}
          hint={t('homeVisits.areas.straightLine')}
          value={d.radius}
          onChangeText={(radius) => set({ radius })}
          keyboardType="decimal-pad"
          inputMode="decimal"
          error={
            d.radius.trim() && radiusMetres(d.radius, miles) === null
              ? t('homeVisits.areas.sizeWrong')
              : undefined
          }
          testID="area-radius"
        />
      )}
      <MapView
        center={salon}
        zoom={10}
        salon={salon}
        areas={drawn ? [] : [drawnShape(d, miles)]}
        drawing={drawn ? d.points : []}
        onPin={drawn ? (p) => set({ points: [...d.points, [p.lat, p.lng]] }) : undefined}
        label={t('homeVisits.areas.map')}
        testID="area-map"
      />
      {drawn && d.points.length > 0 ? (
        <View style={styles.row}>
          <Button
            label={t('homeVisits.areas.undoPoint')}
            icon="rotate"
            size="sm"
            variant="secondary"
            onPress={() => set({ points: d.points.slice(0, -1) })}
            testID="area-undo"
          />
          <Button
            label={t('homeVisits.areas.clearPoints')}
            size="sm"
            variant="ghost"
            onPress={() => set({ points: [] })}
            testID="area-clear"
          />
        </View>
      ) : null}
      <Field label={t('homeVisits.areas.feeKind')}>
        <Choice<FeeKind>
          options={kinds.map((k) => ({ key: k, label: t(`homeVisits.areas.kinds.${k}`) }))}
          value={d.fee_kind}
          onChange={(fee_kind) => set({ fee_kind })}
          testID="area-fee-kind"
        />
      </Field>
      <MoneyInput
        label={t(`homeVisits.areas.feeLabel.${d.fee_kind}`)}
        hint={
          d.fee_kind !== 'fixed' && d.fee_minor
            ? t('homeVisits.areas.feeExample', {
                distance: distance(example),
                amount: formatMoney(feeFor(d.fee_kind, d.fee_minor, example)),
              })
            : undefined
        }
        value={d.fee_minor}
        onChange={(fee_minor) => set({ fee_minor })}
        testID="area-fee"
      />
      <MoneyInput
        label={t('homeVisits.areas.minOrder')}
        hint={t('homeVisits.areas.minOrderHint')}
        value={d.min_order_minor}
        onChange={(min_order_minor) => set({ min_order_minor })}
        testID="area-min-order"
      />
      {d.id ? (
        <SwitchRow
          label={t('homeVisits.areas.active')}
          hint={t('homeVisits.areas.activeHint')}
          value={d.active}
          onChange={(active) => set({ active })}
          testID="area-active"
        />
      ) : null}
      <FormError error={save.error ?? remove.error} />
      <Button
        label={t('common.save')}
        disabled={!input}
        loading={save.isPending}
        onPress={() =>
          input &&
          save.mutate(input, {
            onSuccess: () => {
              toast(t('homeVisits.areas.saved'));
              onDone();
            },
          })
        }
        testID="area-save"
      />
      {d.id && !removing ? (
        <Button
          label={t('homeVisits.areas.remove')}
          icon="trash"
          variant="outline"
          onPress={() => setRemoving(true)}
          testID="area-remove"
        />
      ) : null}
      {d.id && removing ? (
        <>
          <Text variant="small" color="textSecondary">
            {t('homeVisits.areas.removeHint')}
          </Text>
          <Button
            label={t('homeVisits.areas.removeConfirm')}
            variant="danger"
            loading={remove.isPending}
            onPress={() =>
              remove.mutate(d.id!, {
                onSuccess: () => {
                  toast(t('homeVisits.areas.removed'));
                  onDone();
                },
              })
            }
            testID="area-remove-confirm"
          />
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.lg },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
