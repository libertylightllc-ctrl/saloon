/**
 * Pets arriving (Release 6): everyone of the group on one screen, their size and coat as the groomer sees them now, their
 * vaccinations, then checked in together. A new size changes the time, and the price unless the old one is kept.
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import type { Appointment } from '@/features/queue/api';
import { formatMoney, normalizeDigits } from '@/lib/money';
import { spacing } from '@/theme';
import { BottomSheet, Button, Card, Chip, FormError, QueryState, StatusPill, SwitchRow, Text, TextField, useToast } from '@/ui';

import { useCustomerPets, usePetSettings, type Pet } from './api';
import { useArrivals, useCheckInPets, useSizePreview, type Arrival, type CheckInItem } from './arrivalApi';
import { COATS, gramsOf, sizeFor, SIZES, vaccinationState, weightIn, type PetSettings } from './petRules';

interface Row extends CheckInItem {
  /** The weight as typed; not a weight at all: the pet can't be checked in yet. */
  weight: string;
  here: boolean;
}

export function CheckInSheet({ item, onClose }: { item: Appointment | null; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <BottomSheet open={item !== null} onClose={onClose} title={t('pets.arrive.title')} snapPoints={['92%']}>
      {item ? <Arriving key={item.id} item={item} onClose={onClose} /> : null}
    </BottomSheet>
  );
}

function Arriving({ item, onClose }: { item: Appointment; onClose: () => void }) {
  const { business } = useWorkspace();
  const arrivals = useArrivals(item);
  const pets = useCustomerPets(business.id, item.customer_id ?? '');
  const settings = usePetSettings(business.id);
  return (
    <QueryState query={arrivals}>
      {(rows) => (
        <QueryState query={pets}>
          {(all) => <QueryState query={settings}>{(s) => <Form item={item} arrivals={rows} pets={all} settings={s} onClose={onClose} />}</QueryState>}
        </QueryState>
      )}
    </QueryState>
  );
}

function Form({ item, arrivals, pets, settings, onClose }: { item: Appointment; arrivals: Arrival[]; pets: Pet[]; settings: PetSettings; onClose: () => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const { business, branch, role } = useWorkspace();
  const checkIn = useCheckInPets(branch.id, business.id);
  const [changed, setChanged] = useState<Record<string, Partial<Row>>>({});
  const [reason, setReason] = useState('');
  const mayLetIn = role === 'owner' || role === 'manager';

  const rows = arrivals.flatMap((a) => {
    const pet = pets.find((p) => p.id === a.pet_id);
    if (!pet) return [];
    const row: Row = { id: a.id, size: a.pet_size, coat: a.pet_coat, weight_g: null, weight: pet.weight_g ? weightIn(pet.weight_g, settings.weight_unit) : '', keep_price: false, here: true, ...changed[a.id] };
    return [{ ...row, was: a, pet, state: vaccinationState(pet, settings, item.business_date) }];
  });
  const here = rows.filter((r) => r.here);
  const stopped = here.some((r) => r.state.stop);
  const wrong = here.some((r) => r.weight_g === null && r.weight.trim() !== '' && gramsOf(normalizeDigits(r.weight), settings.weight_unit) === undefined);
  const set = (id: string, next: Partial<Row>) => setChanged((all) => ({ ...all, [id]: { ...all[id], ...next } }));

  const submit = () =>
    checkIn.mutate(
      { items: here.map(({ id, size, coat, weight_g, keep_price }) => ({ id, size, coat, weight_g, keep_price })), let_in_reason: stopped ? reason.trim() : null },
      {
        onSuccess: () => {
          toast(t('queue.toast.checkIn', { name: here.map((r) => r.pet.name).join(', ') }));
          onClose();
        },
      },
    );

  return (
    <View style={styles.stack} testID="pet-check-in">
      {rows.map((r) => (
        <Card key={r.id} variant="outlined" style={styles.card} testID={`arrive-${r.pet.name}`}>
          {rows.length > 1 ? (
            <SwitchRow label={r.pet.name} hint={t('pets.arrive.here')} value={r.here} onChange={(v) => set(r.id, { here: v })} testID={`arrive-here-${r.pet.name}`} />
          ) : (
            <Text variant="h4">{r.pet.name}</Text>
          )}
          {r.here ? (
            <>
              {r.pet.warnings.length || r.state.expired.length || r.state.missing.length ? (
                <View style={styles.wrap}>
                  {r.pet.warnings.map((w) => (
                    <StatusPill key={w} tone="warning" label={w} />
                  ))}
                  {r.state.expired.length ? <StatusPill tone="error" label={t('pets.vaccines.expired', { names: r.state.expired.join(', ') })} /> : null}
                  {r.state.missing.length ? <StatusPill tone="error" label={t('pets.vaccines.missing', { names: r.state.missing.join(', ') })} /> : null}
                </View>
              ) : null}
              <TextField
                label={t('pets.fields.weight', { unit: settings.weight_unit })}
                value={r.weight}
                onChangeText={(weight) => {
                  const grams = gramsOf(normalizeDigits(weight), settings.weight_unit);
                  const size = r.pet.kind === 'dog' && grams ? sizeFor(grams, settings) : null;
                  set(r.id, { weight, weight_g: grams ?? null, ...(size ? { size } : {}) });
                }}
                keyboardType="decimal-pad"
                maxLength={7}
                error={r.weight.trim() && r.weight_g === null && gramsOf(normalizeDigits(r.weight), settings.weight_unit) === undefined ? t('pets.weightWrong') : undefined}
                testID={`arrive-weight-${r.pet.name}`}
              />
              <Text variant="bodyStrong">{t('pets.fields.size')}</Text>
              <View style={styles.wrap}>
                {SIZES.map((s) => (
                  <Chip key={s} label={t(`pets.size.${s}`)} selected={r.size === s} onPress={() => set(r.id, { size: s })} testID={`arrive-size-${r.pet.name}-${s}`} />
                ))}
              </View>
              <Text variant="bodyStrong">{t('pets.fields.coat')}</Text>
              <View style={styles.wrap}>
                {COATS.map((c) => (
                  <Chip key={c} label={t(`pets.coat.${c}`)} selected={r.coat === c} onPress={() => set(r.id, { coat: c })} testID={`arrive-coat-${r.pet.name}-${c}`} />
                ))}
              </View>
              {r.size !== r.was.pet_size || r.coat !== r.was.pet_coat ? <Change row={r} onKeep={(keep_price) => set(r.id, { keep_price })} /> : null}
            </>
          ) : null}
        </Card>
      ))}
      {stopped ? (
        <View style={styles.wrap}>
          <Text color="primaryText">{t('errors.vaccination_needed')}</Text>
          {mayLetIn ? <TextField label={t('pets.visit.reason')} value={reason} onChangeText={setReason} maxLength={300} testID="let-in-reason" /> : null}
        </View>
      ) : null}
      <FormError error={checkIn.error} />
      <Button
        label={t('queue.actions.checkIn')}
        loading={checkIn.isPending}
        disabled={here.length === 0 || wrong || (stopped && (!mayLetIn || reason.trim().length < 3))}
        onPress={submit}
        testID="pet-check-in-save"
      />
    </View>
  );
}

/** What the new size or coat changes, before it is saved. */
function Change({ row, onKeep }: { row: Row; onKeep: (keep: boolean) => void }) {
  const { t } = useTranslation();
  const preview = useSizePreview(row.id, row.size, row.coat, true);
  const p = preview.data;
  if (!p) return null;
  const costs = p.price_after !== p.price_before;
  return (
    <View style={styles.change} testID={`arrive-change-${row.id}`}>
      <Text color="textSecondary">
        {t('pets.arrive.change', {
          before: `${t('common.minutes', { n: p.minutes_before })} · ${formatMoney(p.price_before)}`,
          after: `${t('common.minutes', { n: p.minutes_after })} · ${formatMoney(row.keep_price ? p.price_before : p.price_after)}`,
        })}
      </Text>
      {p.late ? <Text color="primaryText">{t('pets.arrive.late')}</Text> : null}
      {costs ? <SwitchRow label={t('pets.arrive.keep', { amount: formatMoney(p.price_before) })} value={row.keep_price} onChange={onKeep} testID="arrive-keep-price" /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.lg },
  card: { gap: spacing.md, alignItems: 'stretch' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  change: { gap: spacing.sm },
});
