import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { COUNTRIES, countryName } from '@/lib/countries';
import { spacing } from '@/theme';
import { Chip, TextField } from '@/ui';

const SHOWN = 6;

/** Type part of a country's name or its code, then tap it. */
export function CountryFinder({
  value,
  onChange,
  label,
  testID,
}: {
  value: string | null;
  onChange: (code: string) => void;
  label: string;
  testID: string;
}) {
  const { i18n } = useTranslation();
  const [text, setText] = useState('');
  const q = text.trim().toLowerCase();
  const found = q
    ? COUNTRIES.filter(
        (c) =>
          c.code.toLowerCase() === q ||
          c.name.toLowerCase().includes(q) ||
          countryName(c.code, i18n.language).toLowerCase().includes(q),
      )
    : COUNTRIES.filter((c) => c.code === value);
  return (
    <View style={styles.box}>
      <TextField label={label} value={text} onChangeText={setText} testID={testID} />
      <View style={styles.chips}>
        {found.slice(0, SHOWN).map((c) => (
          <Chip
            key={c.code}
            label={countryName(c.code, i18n.language)}
            selected={c.code === value}
            onPress={() => onChange(c.code)}
            testID={`${testID}-${c.code}`}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
