import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useTerms } from '@/features/mode/useTerms';
import { spacing } from '@/theme';
import { BottomSheet, ListRow, SectionHeader, StatusPill, Text } from '@/ui';

import { money } from './parts';
import type { ImportFlowState } from './useImportFlow';

/** Services and people of coming bookings that the salon doesn't have under that name: chosen by the owner, once each. */
export function NamesStep({ flow }: { flow: ImportFlowState }) {
  const { t } = useTranslation();
  const terms = useTerms();
  const [open, setOpen] = useState<{ of: 'services' | 'staff'; name: string } | null>(null);
  const label = (of: 'services' | 'staff', name: string) => {
    const id = flow.chosen[of][name];
    if (!id) return null;
    if (id === 'leave') return t('bring.names.leave');
    if (id === 'anyone') return t('bring.names.anyone');
    return flow.lists[of].find((x) => x.id === id)?.name ?? null;
  };
  const choose = (id: string) => {
    if (open) flow.setChosen((c) => ({ ...c, [open.of]: { ...c[open.of], [open.name]: id } }));
    setOpen(null);
  };
  const options = open
    ? [
        ...(open.of === 'staff' ? [{ id: 'anyone', name: t('bring.names.anyone'), meta: undefined }] : []),
        ...(open.of === 'services' ? flow.lists.services.map((s) => ({ id: s.id, name: s.name, meta: money(s.price_minor, flow.lists.currency) })) : flow.lists.staff.map((s) => ({ ...s, meta: undefined }))),
        { id: 'leave', name: t('bring.names.leave'), meta: undefined },
      ]
    : [];
  return (
    <View style={styles.body}>
      <Text color="textSecondary">{t('bring.names.hint')}</Text>
      {(['services', 'staff'] as const).map((of) =>
        flow.names[of].length ? (
          <View key={of} style={styles.list}>
            <SectionHeader title={of === 'services' ? t('bring.kind.services') : terms.staffPlural} />
            {flow.names[of].map((name, i) => {
              const chosen = label(of, name);
              return (
                <ListRow
                  key={name}
                  title={name}
                  titleLines={2}
                  badges={<StatusPill tone={chosen ? 'primary' : 'warning'} label={chosen ?? t('bring.names.choose')} wrap />}
                  chevron
                  onPress={() => setOpen({ of, name })}
                  testID={`import-name-${of}-${i}`}
                />
              );
            })}
          </View>
        ) : null,
      )}
      <BottomSheet open={open !== null} onClose={() => setOpen(null)} title={open?.name}>
        <View style={styles.list}>
          {options.map((o) => (
            <ListRow key={o.id} title={o.name} meta={o.meta ? [o.meta] : undefined} onPress={() => choose(o.id)} testID={`import-pick-${o.name}`} />
          ))}
        </View>
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.xl },
  list: { gap: spacing.md },
});
