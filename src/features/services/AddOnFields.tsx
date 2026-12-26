/** Add-Ons in a service's form (Release 7): groups ("Hair Length") of choices, each with what it adds in money and time. */
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Choice } from '@/features/leave/parts';
import { WholeField } from '@/features/prepaid/fields';
import { spacing } from '@/theme';
import { Button, Card, IconButton, MoneyInput, SwitchRow, Text, TextField } from '@/ui';

import { draftProblem, MOST_ADD_ONS, MOST_GROUPS, type AddOnDraft, type GroupDraft } from './addOnDrafts';

let made = 0;
const newItem = (): AddOnDraft => ({ key: `new-${++made}`, name: '', price_minor: null, minutes: null });
const newGroup = (): GroupDraft => ({ key: `new-${++made}`, name: '', pick: 'one', required: false, items: [newItem()] });

export function AddOnFields({ value, onChange, showMissing }: { value: GroupDraft[]; onChange: (value: GroupDraft[]) => void; showMissing: boolean }) {
  const { t } = useTranslation();
  const set = (key: string, change: Partial<GroupDraft>) => onChange(value.map((g) => (g.key === key ? { ...g, ...change } : g)));
  return (
    <View style={styles.stack} testID="service-add-ons">
      <View style={styles.head}>
        <Text variant="bodyStrong">{t('addOns.title')}</Text>
        <Text variant="small" color="textSecondary">
          {t('addOns.formHint')}
        </Text>
      </View>
      {value.map((g, i) => (
        <GroupCard key={g.key} group={g} n={i + 1} problem={showMissing ? draftProblem(g) : null} onChange={(c) => set(g.key, c)} onRemove={() => onChange(value.filter((x) => x.key !== g.key))} />
      ))}
      {value.length < MOST_GROUPS ? (
        <Button label={t('addOns.addGroup')} icon="plus" size="md" variant="secondary" onPress={() => onChange([...value, newGroup()])} testID="add-on-group-add" />
      ) : null}
    </View>
  );
}

function GroupCard({ group: g, n, problem, onChange, onRemove }: { group: GroupDraft; n: number; problem: ReturnType<typeof draftProblem>; onChange: (change: Partial<GroupDraft>) => void; onRemove: () => void }) {
  const { t } = useTranslation();
  const item = (key: string, change: Partial<AddOnDraft>) => onChange({ items: g.items.map((o) => (o.key === key ? { ...o, ...change } : o)) });
  return (
    <Card variant="outlined" style={styles.card} testID={`add-on-group-${n}`}>
      <View style={styles.row}>
        <View style={styles.flex}>
          <TextField label={t('addOns.groupName')} placeholder={t('addOns.groupExample')} value={g.name} onChangeText={(name) => onChange({ name })} maxLength={40} testID={`add-on-group-name-${n}`} />
        </View>
        <IconButton icon="trash" variant="plain" accessibilityLabel={t('addOns.removeGroup')} onPress={onRemove} testID={`add-on-group-remove-${n}`} />
      </View>
      <Choice<GroupDraft['pick']>
        options={[
          { key: 'one', label: t('addOns.pickOne') },
          { key: 'any', label: t('addOns.pickAny') },
        ]}
        value={g.pick}
        onChange={(pick) => onChange({ pick })}
        testID={`add-on-pick-${n}`}
      />
      {g.pick === 'one' ? (
        <SwitchRow label={t('addOns.required')} hint={t('addOns.requiredHint')} value={g.required} onChange={(required) => onChange({ required })} testID={`add-on-required-${n}`} />
      ) : null}
      {g.items.map((o, k) => (
        <View key={o.key} style={styles.item}>
          <View style={styles.row}>
            <View style={styles.flex}>
              <TextField label={t('addOns.itemName')} value={o.name} onChangeText={(name) => item(o.key, { name })} maxLength={40} testID={`add-on-name-${n}-${k + 1}`} />
            </View>
            <IconButton icon="x" variant="plain" accessibilityLabel={t('addOns.removeItem')} onPress={() => onChange({ items: g.items.filter((x) => x.key !== o.key) })} testID={`add-on-remove-${n}-${k + 1}`} />
          </View>
          <View style={styles.pair}>
            <View style={styles.money}>
              <MoneyInput label={t('addOns.extraPrice')} value={o.price_minor} onChange={(price_minor) => item(o.key, { price_minor })} testID={`add-on-price-${n}-${k + 1}`} />
            </View>
            <View style={styles.flex}>
              <WholeField label={t('addOns.extraMinutes')} value={o.minutes} min={0} max={300} onChange={(minutes) => item(o.key, { minutes })} testID={`add-on-minutes-${n}-${k + 1}`} />
            </View>
          </View>
        </View>
      ))}
      {problem ? (
        <Text variant="small" color="primaryText" accessibilityLiveRegion="polite" testID={`add-on-problem-${n}`}>
          {t(`addOns.missing.${problem}`)}
        </Text>
      ) : null}
      {g.items.length < MOST_ADD_ONS ? (
        <Button label={t('addOns.addItem')} icon="plus" size="sm" variant="ghost" onPress={() => onChange({ items: [...g.items, newItem()] })} testID={`add-on-add-${n}`} />
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.md },
  head: { gap: 2 },
  card: { gap: spacing.md, alignItems: 'stretch' },
  item: { gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm },
  // Inputs line up even when one label takes two lines.
  pair: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.md },
  money: { flex: 1.5, minWidth: 0 },
  flex: { flex: 1, minWidth: 0 },
});
