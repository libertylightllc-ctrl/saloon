/** Cancellation Policy in Booking Rules (Release 7 C-1): the switch, and the salon's own words in the languages it chooses. */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { LANGUAGES, type Language } from '@/lib/i18n';
import { spacing } from '@/theme';
import { Chip, SwitchRow, Text, TextField } from '@/ui';

import type { BookingRules } from './bookingRulesApi';

export function PolicyRules({ rules, onChange }: { rules: BookingRules; onChange: (patch: Partial<BookingRules>) => void }) {
  const { t, i18n } = useTranslation();
  const written = (code: Language) => Boolean(rules.policy[code]?.trim());
  const [picked, setPicked] = useState<Language | null>(null);
  const language = picked ?? LANGUAGES.find((l) => written(l.code))?.code ?? (i18n.language as Language);
  const name = LANGUAGES.find((l) => l.code === language)?.nativeName ?? language;
  return (
    <View style={styles.block}>
      <SwitchRow label={t('policy.title')} hint={t('policy.switchHint')} value={rules.policy_on} onChange={(policy_on) => onChange({ policy_on })} testID="rule-policy" />
      {rules.policy_on ? (
        <>
          <View style={styles.chips}>
            {LANGUAGES.map((l) => (
              <Chip key={l.code} label={l.nativeName} icon={written(l.code) ? 'check' : undefined} selected={l.code === language} onPress={() => setPicked(l.code)} testID={`policy-language-${l.code}`} />
            ))}
          </View>
          <TextField
            label={t('policy.words', { language: name })}
            hint={t('policy.wordsHint')}
            placeholder={t('policy.example')}
            value={rules.policy[language] ?? ''}
            onChangeText={(words) => onChange({ policy: { ...rules.policy, [language]: words } })}
            maxLength={1000}
            multiline
            numberOfLines={6}
            testID="policy-words"
          />
          <Text variant="small" color="textSecondary">
            {t('policy.yours')}
          </Text>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: spacing.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
