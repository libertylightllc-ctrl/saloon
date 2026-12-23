/**
 * One service picker for packages, memberships and the loyalty stamp card (Release 3.1, part C): the chosen services
 * on top (with a stepper for a package's sessions: 0 takes it out), a search box, then the salon's active services by
 * category with Select All / Clear All for each, those without a category under "Other Services".
 * testIDs: `<prefix>-service-<name>` (a service's tick), `<prefix>-sessions-<name>` (its chosen row; the stepper's
 * buttons add -plus / -minus), `<prefix>-chosen-<name>` (a chosen tick to take off), `<prefix>-service-search`,
 * `<prefix>-no-match`, `<prefix>-select-all-<category>`, `<prefix>-clear-<category>`.
 */
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { useCatalog } from '@/features/catalog/api';
import { SizeChips } from '@/features/pets/SizeChips';
import { formatMoney } from '@/lib/money';
import { spacing, useTheme } from '@/theme';
import { Button, Chip, Icon, Stepper, Text, TextField } from '@/ui';

import type { PackageItem } from '../api';
import { Field } from '../fields';
import { groupServices, type PickGroup, type PickService } from './pickerGroups';

/** A package's new service starts with 10 sessions (as before Release 3.1). */
export const DEFAULT_SESSIONS = 10;

export interface ServicePickerProps {
  businessId: string;
  label: string;
  /** The chosen services in the order chosen; `sessions` counts only with `withSessions`. */
  value: PackageItem[];
  onChange: (value: PackageItem[]) => void;
  /** Packages: a stepper for each chosen service's sessions. */
  withSessions?: boolean;
  testID: string;
}

/** The salon's active services, with their categories, for the picker and the summary card. */
export function usePickerServices(businessId: string) {
  const catalog = useCatalog(businessId);
  return useMemo(() => {
    const services: PickService[] = (catalog.data?.services ?? [])
      .filter((s) => s.status === 'active')
      .map((s) => ({
        id: s.id,
        name: s.name,
        price_minor: Number(s.price_minor),
        category_id: s.category_id,
        for_pets: s.for_pets,
      }));
    return {
      services,
      categories: catalog.data?.categories ?? [],
      loaded: catalog.data !== undefined,
    };
  }, [catalog.data]);
}

export function ServicePicker({
  businessId,
  label,
  value,
  onChange,
  withSessions,
  testID,
}: ServicePickerProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { services, categories, loaded } = usePickerServices(businessId);
  const [query, setQuery] = useState('');
  const byId = new Map(services.map((s) => [s.id, s]));
  const chosen = value.filter((v) => byId.has(v.service_id));
  const picked = new Set(chosen.map((v) => v.service_id));
  const groups = groupServices(services, categories, query);

  const add = (list: PickService[]) =>
    onChange([
      ...value,
      ...list
        .filter((s) => !picked.has(s.id))
        .map((s) => ({ service_id: s.id, sessions: DEFAULT_SESSIONS })),
    ]);
  const remove = (ids: Set<string>) => onChange(value.filter((v) => !ids.has(v.service_id)));
  const setSessions = (id: string, n: number) =>
    n <= 0
      ? remove(new Set([id]))
      : onChange(value.map((v) => (v.service_id === id ? { ...v, sessions: n } : v)));

  return (
    <Field label={label}>
      <View style={styles.wrap} testID={`${testID}-services`}>
        {chosen.length > 0 ? (
          <View
            style={[
              styles.chosen,
              { backgroundColor: theme.colors.primary50, borderRadius: theme.radius.md },
            ]}
          >
            <Text variant="small" weight="semibold" color="textOnTint">
              {t('picker.chosen')}
            </Text>
            {withSessions ? (
              chosen.map((v) => {
                const s = byId.get(v.service_id)!;
                return (
                  <View key={v.service_id} style={styles.group}>
                    <View style={styles.sessionRow} testID={`${testID}-sessions-${s.name}`}>
                      <Text style={styles.flex}>{s.name}</Text>
                      <Stepper
                        value={v.sessions}
                        min={0}
                        max={500}
                        showAddAtZero={false}
                        itemLabel={s.name}
                        onChange={(n) => setSessions(v.service_id, n)}
                        testID={`${testID}-sessions-${s.name}`}
                      />
                    </View>
                    {s.for_pets ? (
                      <SizeChips
                        value={v.sizes ?? []}
                        onChange={(sizes) =>
                          onChange(
                            value.map((x) =>
                              x.service_id === v.service_id
                                ? { ...x, sizes: sizes.length ? sizes : null }
                                : x,
                            ),
                          )
                        }
                        testID={`${testID}-size-${s.name}`}
                      />
                    ) : null}
                  </View>
                );
              })
            ) : (
              <View style={styles.chips}>
                {chosen.map((v) => {
                  const s = byId.get(v.service_id)!;
                  return (
                    <Chip
                      key={v.service_id}
                      label={s.name}
                      icon="x"
                      selected
                      onPress={() => remove(new Set([s.id]))}
                      testID={`${testID}-chosen-${s.name}`}
                    />
                  );
                })}
              </View>
            )}
          </View>
        ) : null}
        {loaded && services.length === 0 ? (
          <Text color="textSecondary">{t('services.empty')}</Text>
        ) : (
          <TextField
            value={query}
            onChangeText={setQuery}
            placeholder={t('picker.search')}
            accessibilityLabel={t('picker.search')}
            start={<Icon name="search" size={18} color={theme.colors.textSecondary} />}
            testID={`${testID}-service-search`}
          />
        )}
        {loaded && services.length > 0 && groups.length === 0 ? (
          <Text color="textSecondary" testID={`${testID}-no-match`}>
            {t('picker.noMatch', { text: query.trim() })}
          </Text>
        ) : null}
        {groups.map((g) => (
          <Group
            key={g.key}
            group={g}
            picked={picked}
            onAdd={add}
            onRemove={remove}
            testID={testID}
          />
        ))}
      </View>
    </Field>
  );
}

function Group({
  group,
  picked,
  onAdd,
  onRemove,
  testID,
}: {
  group: PickGroup;
  picked: Set<string>;
  onAdd: (list: PickService[]) => void;
  onRemove: (ids: Set<string>) => void;
  testID: string;
}) {
  const { t } = useTranslation();
  const name = group.name ?? t('picker.other');
  const some = group.services.some((s) => picked.has(s.id));
  const all = group.services.every((s) => picked.has(s.id));
  return (
    <View style={styles.group}>
      <View style={styles.groupHead}>
        <Text variant="small" weight="semibold" color="textSecondary" style={styles.flex}>
          {name}
        </Text>
        {!all ? (
          <Button
            label={t('picker.selectAll')}
            variant="ghost"
            size="sm"
            onPress={() => onAdd(group.services)}
            testID={`${testID}-select-all-${name}`}
          />
        ) : null}
        {some ? (
          <Button
            label={t('picker.clear')}
            variant="ghost"
            size="sm"
            onPress={() => onRemove(new Set(group.services.map((s) => s.id)))}
            testID={`${testID}-clear-${name}`}
          />
        ) : null}
      </View>
      {group.services.map((s) => (
        <PickRow
          key={s.id}
          service={s}
          on={picked.has(s.id)}
          onPress={() => (picked.has(s.id) ? onRemove(new Set([s.id])) : onAdd([s]))}
          testID={`${testID}-service-${s.name}`}
        />
      ))}
    </View>
  );
}

/** A tick box, the service's name and its normal price. */
function PickRow({
  service,
  on,
  onPress,
  testID,
}: {
  service: PickService;
  on: boolean;
  onPress: () => void;
  testID: string;
}) {
  const theme = useTheme();
  return (
    <Pressable
      role="checkbox"
      aria-checked={on}
      aria-label={service.name}
      onPress={onPress}
      style={styles.row}
      testID={testID}
    >
      <View
        style={[
          styles.box,
          {
            borderColor: on ? theme.colors.primary500 : theme.colors.border,
            borderRadius: theme.radius.sm - 2,
          },
          on && { backgroundColor: theme.colors.primary500 },
        ]}
      >
        {on ? <Icon name="check" size={16} color={theme.colors.onAccent} /> : null}
      </View>
      <Text style={styles.flex}>{service.name}</Text>
      <Text variant="small" color="textSecondary" tabular>
        {formatMoney(service.price_minor)}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.md },
  chosen: { padding: spacing.md, gap: spacing.sm },
  sessionRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 40 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  group: { gap: 2 },
  groupHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, minHeight: 36 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 48 },
  box: { width: 24, height: 24, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1 },
});

/** The picker with ticks only (memberships, the stamp card): the chosen services' ids. */
export function ServiceTickPicker({
  value,
  onChange,
  ...rest
}: Omit<ServicePickerProps, 'value' | 'onChange' | 'withSessions'> & {
  value: string[];
  onChange: (ids: string[]) => void;
}) {
  return (
    <ServicePicker
      {...rest}
      value={value.map((id) => ({ service_id: id, sessions: 1 }))}
      onChange={(items) => onChange(items.map((i) => i.service_id))}
    />
  );
}
