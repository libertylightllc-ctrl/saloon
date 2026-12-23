/**
 * Settings → Home Service (Release 4, the owner's): on or off for this branch, the salon's pin, where it goes and for
 * what fee, and the rules of the travel fee and of payments at the customer's home.
 */
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { useCatalog } from '@/features/catalog/api';
import { Choice, Field } from '@/features/leave/parts';
import { useTerms } from '@/features/mode/useTerms';
import { useLocked } from '@/features/plan/locks';
import { WholeField } from '@/features/prepaid/fields';
import { formatMoney } from '@/lib/money';
import { spacing } from '@/theme';
import {
  Button,
  Card,
  EmptyState,
  FormError,
  HeaderBand,
  Icon,
  ListRow,
  QueryState,
  Screen,
  SectionHeader,
  StatusPill,
  SwitchRow,
  Text,
  useToast,
} from '@/ui';

import { homeSettings, useAreas, useSaveHomeSettings, type Area, type TravelTax } from './api';
import { draftOf, newArea, type AreaDraft } from './areaDraft';
import { AreaSheet } from './AreaSheet';
import { MapView } from './map/MapView';
import { PinPicker } from './map/PinPicker';
import { mapStart } from './map/start';
import { useHomeText } from './useHomeText';

const TAXES: TravelTax[] = ['as_services', 'standard', 'none'];

export function HomeServiceScreen() {
  const { t } = useTranslation();
  const toast = useToast();
  const router = useRouter();
  const terms = useTerms();
  const { business, branch, rules } = useWorkspace();
  const locked = useLocked()('home_service');
  const saved = homeSettings(branch);
  const save = useSaveHomeSettings(branch.id);
  const areas = useAreas(branch.id);
  const catalog = useCatalog(business.id);
  const text = useHomeText(business.country_code);
  const [form, setForm] = useState(saved);
  const [area, setArea] = useState<AreaDraft | null>(null);
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));
  const start = mapStart(business.country_code, business.timezone);
  const atHome = (catalog.data?.services ?? []).filter(
    (s) => s.status === 'active' && s.place !== 'salon',
  ).length;
  const active = (areas.data ?? []).filter((a) => a.active);
  // What a customer needs before the first home visit can be booked online.
  const missing = !form.on
    ? []
    : [
        ...(form.pin ? [] : [t('homeVisits.setup.needPin')]),
        ...(areas.data && active.length === 0 ? [t('homeVisits.setup.needArea')] : []),
        ...(catalog.data && atHome === 0 ? [t('homeVisits.setup.needService')] : []),
      ];

  const submit = () =>
    save.mutate(
      {
        home_service: form.on,
        ...(form.pin ? { lat: form.pin.lat, lng: form.pin.lng } : {}),
        travel_min: form.travelMin,
        travel_tax: form.travelTax,
        travel_commission: form.travelCommission,
        staff_home_pay: form.staffHomePay,
      },
      { onSuccess: () => toast(t('homeVisits.setup.saved')) },
    );

  const areaMeta = (a: Area) => [
    a.shape === 'radius'
      ? t('homeVisits.areas.within', { distance: text.distance(a.radius_m ?? 0) })
      : t('homeVisits.areas.drawnShape'),
    a.min_order_minor > 0
      ? t('homeVisits.areas.minOrderIs', { amount: formatMoney(Number(a.min_order_minor)) })
      : t('homeVisits.areas.noMinOrder'),
  ];

  return (
    <Screen
      header={<HeaderBand title={t('homeVisits.title')} subtitle={branch.name} onBack />}
      footer={
        <Button
          label={t('common.save')}
          onPress={submit}
          disabled={form.travelMin === null || (locked && !saved.on)}
          loading={save.isPending}
          testID="home-save"
        />
      }
    >
      <View style={styles.body}>
        <View style={styles.section}>
          <SwitchRow
            label={t('homeVisits.setup.on')}
            hint={t('homeVisits.setup.onHint')}
            value={form.on}
            disabled={locked && !form.on}
            onChange={(on) => set({ on })}
            testID="home-on"
          />
          {missing.length ? (
            <Card variant="tinted" style={styles.todo} testID="home-missing">
              <Text variant="bodyStrong">{t('homeVisits.setup.stillNeeded')}</Text>
              {missing.map((line) => (
                <View key={line} style={styles.line}>
                  <Icon name="alert" size={16} />
                  <Text style={styles.flex}>{line}</Text>
                </View>
              ))}
            </Card>
          ) : null}
        </View>

        <View style={styles.section}>
          <SectionHeader title={t('homeVisits.setup.place')} />
          <PinPicker
            value={form.pin}
            onChange={(pin) => set({ pin })}
            center={start.center}
            zoom={start.zoom}
            label={t('homeVisits.setup.pin')}
            hint={t('homeVisits.setup.pinHint')}
            testID="home-pin"
          />
        </View>

        <View style={styles.section}>
          <SectionHeader title={t('homeVisits.areas.title')} />
          <Text variant="small" color="textSecondary">
            {t('homeVisits.areas.hint')}
          </Text>
          {saved.pin && active.length ? (
            <MapView
              center={saved.pin}
              salon={saved.pin}
              areas={active}
              label={t('homeVisits.areas.map')}
              testID="home-areas-map"
            />
          ) : null}
          <QueryState
            query={areas}
            isEmpty={(rows) => rows.length === 0}
            empty={<EmptyState illustration="no-results" message={t('homeVisits.areas.none')} />}
          >
            {(rows) => (
              <View style={styles.list}>
                {rows.map((a) => (
                  <ListRow
                    key={a.id}
                    title={a.name}
                    meta={areaMeta(a)}
                    badges={
                      a.active ? undefined : (
                        <StatusPill tone="neutral" label={t('homeVisits.areas.off')} />
                      )
                    }
                    trailing={
                      <Text variant="bodyStrong" tabular>
                        {text.fee(a.fee_kind, Number(a.fee_minor))}
                      </Text>
                    }
                    chevron
                    onPress={() => setArea(draftOf(a, text.miles))}
                    testID={`area-${a.name}`}
                  />
                ))}
              </View>
            )}
          </QueryState>
          {locked ? null : (
            <Button
              label={t('homeVisits.areas.add')}
              icon="plus"
              variant="secondary"
              disabled={!saved.pin}
              onPress={() => setArea(newArea(text.miles))}
              testID="area-add"
            />
          )}
          {saved.pin ? null : (
            <Text variant="small" color="textSecondary">
              {t('homeVisits.areas.pinFirst')}
            </Text>
          )}
        </View>

        <View style={styles.section}>
          <SectionHeader title={t('homeVisits.setup.services')} />
          <ListRow
            title={t('homeVisits.setup.servicesRow')}
            meta={[t('homeVisits.setup.servicesCount', { count: atHome })]}
            chevron
            onPress={() => router.push('/services')}
            testID="home-services"
          />
        </View>

        <View style={styles.section}>
          <SectionHeader title={t('homeVisits.setup.travel')} />
          <WholeField
            label={t('homeVisits.setup.travelMin')}
            hint={t('homeVisits.setup.travelMinHint')}
            value={form.travelMin}
            max={240}
            onChange={(travelMin) => set({ travelMin: travelMin as number })}
            testID="home-travel-min"
          />
          <Field label={t('homeVisits.setup.tax')} hint={t('homeVisits.setup.taxHint')}>
            <Choice<TravelTax>
              options={TAXES.map((key) => ({ key, label: t(`homeVisits.setup.taxes.${key}`) }))}
              value={form.travelTax}
              onChange={(travelTax) => set({ travelTax })}
              testID="home-tax"
            />
          </Field>
          <SwitchRow
            label={t('homeVisits.setup.commission')}
            hint={t('homeVisits.setup.commissionHint')}
            value={form.travelCommission}
            onChange={(travelCommission) => set({ travelCommission })}
            testID="home-commission"
          />
          <SwitchRow
            label={t('homeVisits.setup.staffPay')}
            hint={t('homeVisits.setup.staffPayHint')}
            value={form.staffHomePay}
            onChange={(staffHomePay) => set({ staffHomePay })}
            testID="home-staff-pay"
          />
          {rules.staffSeePhones ? null : (
            <ListRow
              title={t('homeVisits.setup.message')}
              meta={[
                t('homeVisits.setup.messageHint', {
                  setting: t('controls.staffSeePhones', { staff: terms.staffPlural }),
                }),
              ]}
              chevron
              onPress={() => router.push('/settings/controls')}
              testID="home-message"
            />
          )}
        </View>
        <FormError error={save.error} />
      </View>
      {saved.pin ? (
        <AreaSheet draft={area} salon={saved.pin} onClose={() => setArea(null)} />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing['2xl'] },
  section: { gap: spacing.md },
  list: { gap: spacing.md },
  todo: { gap: spacing.sm },
  line: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
});
