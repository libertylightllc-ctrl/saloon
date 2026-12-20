/**
 * An amount that may be left empty (a membership's joining fee): empty or 0 means none. What is typed stays as typed;
 * an amount the currency can't take says so under the field and tells the form (Save stays off), instead of being
 * read as "none" (Release 3.1, part D).
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { numericFontFamily } from '@/lib/fonts';
import { activeCurrency, formatAmount, parseMoney } from '@/lib/money';
import { Text, TextField } from '@/ui';

import { useReportWrong } from './useFieldErrors';

export function OptionalMoneyField({
  label,
  hint,
  value,
  onChange,
  onWrong,
  testID,
}: {
  label: string;
  hint?: string;
  /** Minor units, or null for none. */
  value: number | null;
  onChange: (value: number | null) => void;
  onWrong?: (isWrong: boolean) => void;
  testID: string;
}) {
  const { t } = useTranslation();
  const currency = activeCurrency();
  const [text, setText] = useState(
    value === null ? '' : formatAmount(value, currency, { grouping: false }),
  );
  const parsed = text.trim() === '' ? null : parseMoney(text, currency);
  const wrong = text.trim() !== '' && (parsed === null || parsed < 0);
  useReportWrong(wrong, onWrong);
  return (
    <TextField
      label={label}
      hint={hint}
      value={text}
      placeholder={formatAmount(0, currency)}
      keyboardType="decimal-pad"
      inputMode="decimal"
      error={wrong ? t('common.invalidAmount') : undefined}
      start={
        <Text variant="bodyStrong" color="textSecondary">
          {currency}
        </Text>
      }
      onChangeText={(next) => {
        setText(next);
        const v = next.trim() === '' ? null : parseMoney(next, currency);
        onChange(v !== null && v > 0 ? v : null);
      }}
      style={{ fontFamily: numericFontFamily('medium') }}
      testID={testID}
    />
  );
}
