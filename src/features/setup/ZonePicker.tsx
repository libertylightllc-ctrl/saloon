import { useState } from 'react';
import { useController, type Control } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { searchZones, zoneLabel } from '@/lib/zoneNames';
import { semantic, spacing, useTheme } from '@/theme';
import { Icon, ListRow, SearchBar, Text } from '@/ui';

import type { CountryValues } from './CountryStep';

/**
 * The time zone of a salon in a country the list lacks ("Other country"): the city chosen, and a search by city in
 * the person's language or in English, instead of typing a code like "America/New_York" (Batch 2, item 11).
 */
export function ZonePicker({ control }: { control: Control<CountryValues> }) {
  const { t } = useTranslation();
  const { field, fieldState } = useController({ control, name: 'timezone' });
  return (
    <>
      <ZoneChoice value={field.value} onChange={field.onChange} />
      {fieldState.error?.message ? (
        <Text variant="small" style={{ color: semantic.error.hover }}>
          {t(fieldState.error.message as 'validation.timezone')}
        </Text>
      ) : null}
    </>
  );
}

/** The same choice without a form (a branch's own time zone). */
export function ZoneChoice({ value, onChange }: { value: string; onChange: (zone: string) => void }) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const [query, setQuery] = useState('');
  const found = searchZones(query, t, i18n.getFixedT('en'));

  return (
    <View style={styles.body}>
      <Text variant="bodyStrong">{t('setup.country.timezone')}</Text>
      <View style={styles.current} testID="setup-zone-current">
        <Icon name="clock" size={18} color={theme.colors.primary500} />
        <Text style={styles.flex}>{zoneLabel(value, t)}</Text>
      </View>
      <SearchBar value={query} onChangeText={setQuery} placeholder={t('setup.country.zoneSearch')} testID="setup-zone-search" />
      {found.map((zone) => (
        <ListRow
          key={zone}
          title={zoneLabel(zone, t)}
          trailing={zone === value ? <Icon name="check" size={20} color={theme.colors.primary500} /> : undefined}
          onPress={() => {
            onChange(zone);
            setQuery('');
          }}
          testID={`setup-zone-${zone}`}
        />
      ))}
      {query.trim() && found.length === 0 ? (
        <Text variant="small" color="textSecondary">
          {t('setup.country.zoneNone')}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.sm },
  current: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
});
