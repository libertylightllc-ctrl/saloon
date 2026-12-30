import { useTranslation } from 'react-i18next';

import { TextField } from '@/ui';

import { digits } from './api';

/** Six numbers from the authenticator app. A phone offers to fill it in. */
export function CodeField({ value, onChange, onDone, autoFocus }: { value: string; onChange: (code: string) => void; onDone?: () => void; autoFocus?: boolean }) {
  const { t } = useTranslation();
  return (
    <TextField
      label={t('consoleLogin.codeLabel')}
      hint={t('consoleLogin.codeHint')}
      value={value}
      onChangeText={(text) => onChange(digits(text))}
      onSubmitEditing={onDone}
      keyboardType="number-pad"
      inputMode="numeric"
      autoComplete="one-time-code"
      autoFocus={autoFocus}
      testID="console-code"
    />
  );
}
