import { zodResolver } from '@hookform/resolvers/zod';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { z } from 'zod';

import { modeConfig } from '@/features/mode/modeConfig';
import { useWorkspace } from '@/features/auth/session';
import { useCatalog, useEarnsStamps, useSaveService } from '@/features/catalog/api';
import { bathPartOk, type BathPart } from '@/features/pets/bathPart';
import { useLocked } from '@/features/plan/locks';
import { spacing } from '@/theme';
import {
  Button,
  Chip,
  FormError,
  FormMoneyField,
  FormTextField,
  HeaderBand,
  QueryState,
  Screen,
  SwitchRow,
  Text,
  useToast,
  type IconName,
  useCheckFields,
  useGoBack,
} from '@/ui';

import { AddOnFields } from './AddOnFields';
import { BathPartFields } from './BathPartFields';
import { ServiceEndActions } from './DeleteServiceSheet';
import { FreeTimeFields } from './FreeTimeFields';
import { HomeServiceFields, homeOf, useAsksHome, type ServiceHome } from './HomeServiceFields';
import { PetPriceFields } from './PetPriceFields';
import { halfFilled, petPricesOf, type PetPrices } from './petPrices';
import { RecipeEditor, type RecipeDraft } from './RecipeEditor';
import { StaffPriceFields } from './StaffPriceFields';
import { useServiceExtras } from './useServiceExtras';

const minutes = (min: number, max: number) =>
  z
    .string()
    .trim()
    .regex(/^\d+$/, 'validation.number')
    .refine((v) => Number(v) >= min && Number(v) <= max, 'validation.range');

const schema = z.object({
  name: z.string().trim().min(1, 'validation.required').max(60, 'validation.tooLong'),
  category_id: z.string().min(1, 'validation.pickCategory'),
  price_minor: z.number({ message: 'validation.required' }).int().min(0, 'validation.required'),
  // Optional: many services have no fixed time. Empty = no time; otherwise 5 to 600 minutes.
  duration_min: z.union([z.literal(''), minutes(5, 600)]),
  buffer_min: minutes(0, 120),
  requires_room: z.boolean(),
  requires_patch_test: z.boolean(),
  earns_stamps: z.boolean(),
  recipe: z
    .array(z.custom<RecipeDraft>())
    .refine((lines) => lines.every((l) => Number(l.qty) > 0), 'validation.recipeQty'),
});
type Values = z.infer<typeof schema>;

export function ServiceFormScreen() {
  const { t } = useTranslation();
  const goBack = useGoBack();
  const toast = useToast();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { business, branch } = useWorkspace();
  const catalog = useCatalog(business.id);
  const save = useSaveService(business.id);
  const existing = catalog.data?.services.find((s) => s.id === id);
  // Recipes take from stock, so they are part of Advanced; one already saved stays with the service.
  const recipes = !useLocked()('stock');
  // Earns Stamps (Release 3.1 F): whether the service is on the Loyalty page's list.
  const earns = useEarnsStamps(business.id, id);

  // Home Service (Release 4): where it is done, as saved until the owner changes it here.
  const asksHome = useAsksHome(existing);
  const [changedHome, setHome] = useState<ServiceHome | null>(null);
  const home = changedHome ?? homeOf(existing);

  // Pet Grooming (Release 6): a pet service has a price and time per size. New services of a pet branch are for pets.
  const asksPets = branch.mode === 'pets' || existing?.for_pets === true;
  const [changedForPets, setForPets] = useState<boolean | null>(null);
  const forPets = asksPets && (changedForPets ?? existing?.for_pets ?? !id);
  const [changedPrices, setPrices] = useState<PetPrices | null>(null);
  const petPrices = changedPrices ?? petPricesOf(existing);
  // Bather And Groomer (Release 6B): the bath's part, as saved until it is changed here.
  const [changedBath, setBath] = useState<BathPart | null | undefined>();
  const savedBath = existing?.bath_time_bps ? { time: existing.bath_time_bps, price: existing.bath_price_bps } : null;
  const bath = changedBath === undefined ? savedBath : changedBath;
  const [tried, setTried] = useState(false);
  // A new service whose size prices or add-ons could not be saved: the next Save changes it instead of adding a second one.
  const [madeId, setMadeId] = useState<string | undefined>();

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: '',
      category_id: '',
      price_minor: undefined,
      duration_min: '',
      buffer_min: '0',
      requires_room: false,
      requires_patch_test: false,
      earns_stamps: false,
      recipe: [],
    },
  });
  const [price, minutesTyped] = useWatch({ control: form.control, name: ['price_minor', 'duration_min'] });
  const extras = useServiceExtras(existing, Number(minutesTyped) || 0, forPets);

  useEffect(() => {
    if (!existing) return;
    form.reset({
      name: existing.name,
      category_id: existing.category_id,
      price_minor: existing.price_minor,
      duration_min: existing.duration_min === null ? '' : String(existing.duration_min),
      buffer_min: String(existing.buffer_min),
      requires_room: existing.requires_room,
      requires_patch_test: existing.requires_patch_test,
      earns_stamps: form.getValues('earns_stamps'),
      recipe: existing.recipe.map((r) => ({
        key: r.item_id,
        item_id: r.item_id,
        item_name: r.name,
        unit: r.unit as RecipeDraft['unit'],
        qty: String(r.qty),
      })),
    });
  }, [existing, form]);
  useEffect(() => {
    // Unless the owner already flipped it while the list was loading.
    if (earns.data !== undefined && !form.getFieldState('earns_stamps').isDirty) form.resetField('earns_stamps', { defaultValue: earns.data });
  }, [earns.data, form]);

  const write = (v: Values, status?: 'active' | 'archived') => {
    setTried(true);
    if ((forPets && (halfFilled(petPrices).length || !bathPartOk(bath))) || !extras.ok) return;
    const done = () => {
      toast(t(status === 'archived' ? 'services.archivedToast' : status === 'active' ? 'services.restoredToast' : 'services.saved'));
      goBack();
    };
    save.mutate(
      {
        id: id ?? madeId,
        ...(asksPets ? { for_pets: forPets } : {}),
        ...(forPets ? { bath_time_bps: bath?.time ?? null, bath_price_bps: bath?.price ?? null } : {}),
        category_id: v.category_id,
        name: v.name,
        price_minor: v.price_minor,
        duration_min: v.duration_min === '' ? null : Number(v.duration_min),
        buffer_min: Number(v.buffer_min),
        requires_room: v.requires_room,
        requires_patch_test: v.requires_patch_test,
        // Sent when known (a new service, the list was read, or the owner set it), so an unread list is never cleared.
        ...(!id || earns.isSuccess || form.getFieldState('earns_stamps').isDirty ? { earns_stamps: v.earns_stamps } : {}),
        ...(asksHome ? (home.place === 'salon' ? { place: home.place, home_price_minor: null, home_duration_min: null } : home) : {}),
        status,
        recipe: v.recipe.map((l) =>
          l.item_id ? { item_id: l.item_id, qty: Number(l.qty) } : { item_name: l.item_name, unit: l.unit, qty: Number(l.qty) },
        ),
      },
      {
        onSuccess: (saved) => {
          setMadeId(saved);
          // What failed is shown above Save (extras.error).
          extras.save(saved, changedPrices).then(done, () => undefined);
        },
      },
    );
  };

  const checkFields = useCheckFields();
  const submit = form.handleSubmit((v) => write(v), checkFields);
  const toggleArchive = form.handleSubmit((v) => write(v, existing?.status === 'archived' ? 'active' : 'archived'), checkFields);
  // Types with treatment rooms (ladies salons, wellness studios) ask about rooms and patch tests (brief 5.4).
  const roomsAndPatchTests = modeConfig[branch.mode].usesRooms;

  const body = (data: NonNullable<typeof catalog.data>) => (
    <View style={styles.body}>
      <FormTextField control={form.control} name="name" label={t('services.fields.name')} />
      <Controller
        control={form.control}
        name="category_id"
        render={({ field, fieldState }) => (
          <View style={styles.section}>
            <Text variant="bodyStrong">{t('services.fields.category')}</Text>
            <View style={styles.wrap}>
              {data.categories.map((c) => (
                <Chip
                  key={c.id}
                  icon={c.icon as IconName}
                  label={c.name}
                  selected={field.value === c.id}
                  onPress={() => field.onChange(c.id)}
                  testID={`category-${c.name}`}
                />
              ))}
            </View>
            {fieldState.error?.message ? (
              <Text variant="small" color="primaryText">
                {t(fieldState.error.message as 'validation.required')}
              </Text>
            ) : null}
          </View>
        )}
      />
      <FormMoneyField control={form.control} name="price_minor" label={t('services.fields.price')} />
      <View style={styles.pair}>
        <View style={styles.flex}>
          <FormTextField
            control={form.control}
            name="duration_min"
            label={t('services.fields.duration')}
            placeholder={t('services.fields.durationOptional')}
            keyboardType="number-pad"
          />
        </View>
        <View style={styles.flex}>
          <FormTextField control={form.control} name="buffer_min" label={t('services.fields.buffer')} keyboardType="number-pad" />
        </View>
      </View>
      {asksPets ? <SwitchRow label={t('pets.prices.forPets')} hint={t('pets.prices.forPetsHint')} value={forPets} onChange={setForPets} testID="service-for-pets" /> : null}
      {forPets ? (
        <>
          <BathPartFields key={`bath-${existing?.id ?? 'new'}`} value={bath} onChange={setBath} price={price} minutes={Number(minutesTyped) || 0} showMissing={tried} />
          <PetPriceFields key={existing?.id ?? 'new'} value={petPrices} onChange={setPrices} showMissing={tried} atHome={asksHome && home.place !== 'salon'} />
        </>
      ) : null}
      <AddOnFields value={extras.addOns} onChange={extras.setAddOns} showMissing={tried} />
      {forPets ? null : (
        <>
          <FreeTimeFields key={`free-${existing?.id ?? 'new'}`} value={extras.free} onChange={extras.setFree} minutes={Number(minutesTyped) || 0} showMissing={tried} />
          <StaffPriceFields value={extras.people} onChange={extras.setPeople} price={price} />
        </>
      )}
      {asksHome ? <HomeServiceFields value={home} onChange={setHome} price={price} /> : null}
      {roomsAndPatchTests ? (
        <>
          <Controller
            control={form.control}
            name="requires_room"
            render={({ field }) => (
              <SwitchRow label={t('services.fields.room')} hint={t('services.fields.roomHint')} value={field.value} onChange={field.onChange} />
            )}
          />
          {/* Patch tests are for colour on people. */}
          {forPets ? null : (
            <Controller
              control={form.control}
              name="requires_patch_test"
              render={({ field }) => (
                <SwitchRow label={t('services.fields.patchTest')} value={field.value} onChange={field.onChange} />
              )}
            />
          )}
        </>
      ) : null}
      <Controller
        control={form.control}
        name="earns_stamps"
        render={({ field }) => (
          <SwitchRow
            label={t('services.earnsStamps')}
            hint={t('services.earnsStampsHint')}
            value={field.value}
            onChange={field.onChange}
            testID="service-earns-stamps"
          />
        )}
      />
      {recipes ? <View style={styles.section}>
        <Text variant="bodyStrong">{t('services.fields.recipe')}</Text>
        <Text variant="small" color="textSecondary">
          {t('services.fields.recipeHint')}
        </Text>
        <Controller
          control={form.control}
          name="recipe"
          render={({ field, fieldState }) => (
            <RecipeEditor
              items={data.items}
              value={field.value}
              onChange={field.onChange}
              error={fieldState.error?.message ? t(fieldState.error.message as 'validation.required') : undefined}
            />
          )}
        />
      </View> : null}
      <FormError error={save.error ?? extras.error} />
      <ServiceEndActions
        service={existing}
        saving={save.isPending}
        onToggleArchive={() => void toggleArchive()}
        onDeleted={goBack}
      />
    </View>
  );

  return (
    <Screen
      header={<HeaderBand title={t(id ? 'services.editTitle' : 'services.newTitle')} onBack />}
      footer={<Button label={t('common.save')} onPress={submit} loading={save.isPending || extras.pending} testID="service-save" />}
    >
      <QueryState query={catalog}>{body}</QueryState>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.lg },
  section: { gap: spacing.sm },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  // Inputs line up even when one label takes two lines.
  pair: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.md },
  flex: { flex: 1 },
});
