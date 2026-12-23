import { zodResolver } from '@hookform/resolvers/zod';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { z } from 'zod';

import { modeConfig } from '@/features/mode/modeConfig';
import { useWorkspace } from '@/features/auth/session';
import { useCatalog, useEarnsStamps, useSaveService } from '@/features/catalog/api';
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
} from '@/ui';

import { ServiceEndActions } from './DeleteServiceSheet';
import { HomeServiceFields, homeOf, useAsksHome, type ServiceHome } from './HomeServiceFields';
import { RecipeEditor, type RecipeDraft } from './RecipeEditor';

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
  const router = useRouter();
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
  const price = useWatch({ control: form.control, name: 'price_minor' });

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

  const write = (v: Values, status?: 'active' | 'archived') =>
    save.mutate(
      {
        id,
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
        onSuccess: () => {
          toast(t(status === 'archived' ? 'services.archivedToast' : status === 'active' ? 'services.restoredToast' : 'services.saved'));
          router.back();
        },
      },
    );

  const submit = form.handleSubmit((v) => write(v));
  const toggleArchive = form.handleSubmit((v) => write(v, existing?.status === 'archived' ? 'active' : 'archived'));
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
          <Controller
            control={form.control}
            name="requires_patch_test"
            render={({ field }) => (
              <SwitchRow label={t('services.fields.patchTest')} value={field.value} onChange={field.onChange} />
            )}
          />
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
      <FormError error={save.error} />
      <ServiceEndActions
        service={existing}
        saving={save.isPending}
        onToggleArchive={() => void toggleArchive()}
        onDeleted={() => router.back()}
      />
    </View>
  );

  return (
    <Screen
      header={<HeaderBand title={t(id ? 'services.editTitle' : 'services.newTitle')} onBack />}
      footer={<Button label={t('common.save')} onPress={submit} loading={save.isPending} testID="service-save" />}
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
