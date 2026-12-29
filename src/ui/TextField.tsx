import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { semantic, spacing, useTheme } from '@/theme';

import { IconButton } from './IconButton';
import { NO_OUTLINE } from './noOutline';
import { START_ALIGN, Text, useFontFamily } from './Text';

export interface TextFieldProps extends TextInputProps {
  label?: string;
  error?: string;
  hint?: string;
  /** Content at the start edge inside the field (icon, currency). */
  start?: ReactNode;
  end?: ReactNode;
}

/**
 * Label above, 52 high, error text below. The field someone types in has a clear border in the look's main colour, also for
 * people who use the keyboard; the browser's own box inside it is not drawn. A secret field (password, PIN) gets an eye
 * button that shows or hides what was typed.
 */
export function TextField({
  label,
  error,
  hint,
  start,
  end,
  onFocus,
  onBlur,
  style,
  secureTextEntry,
  testID,
  ...input
}: TextFieldProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const font = useFontFamily();
  const [focused, setFocused] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const borderColor = error
    ? semantic.error.main
    : focused
      ? theme.colors.primary500
      : theme.colors.fieldLine;

  return (
    <View style={styles.wrap}>
      {label ? (
        <Text variant="bodyStrong" color="text">
          {label}
        </Text>
      ) : null}
      <View
        style={[
          styles.field,
          {
            borderColor,
            borderWidth: error ? 1.5 : 1,
            borderRadius: theme.radius.field,
            backgroundColor:
              input.editable === false ? theme.colors.inputFill : theme.colors.surface,
          },
        ]}
      >
        {start}
        <TextInput
          placeholderTextColor={theme.colors.textDisabled}
          selectionColor={theme.colors.primary500}
          accessibilityLabel={label}
          style={[
            styles.input,
            NO_OUTLINE,
            { fontFamily: font('regular'), color: theme.colors.text, textAlign: START_ALIGN },
            style,
          ]}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          secureTextEntry={secureTextEntry && !revealed}
          testID={testID}
          {...input}
        />
        {secureTextEntry ? (
          <IconButton
            icon={revealed ? 'eyeOff' : 'eye'}
            variant="plain"
            size={32}
            accessibilityLabel={t(revealed ? 'common.hidePassword' : 'common.showPassword')}
            onPress={() => setRevealed(!revealed)}
            testID={testID ? `${testID}-reveal` : undefined}
          />
        ) : null}
        {end}
        {/* On top of the border, so nothing moves when someone comes to the field. */}
        {focused ? <View style={[styles.ring, { borderColor, borderRadius: theme.radius.field }]} testID={testID ? `${testID}-ring` : 'field-ring'} /> : null}
      </View>
      {error ? (
        <Text
          variant="small"
          style={{ color: semantic.error.hover }}
          accessibilityLiveRegion="polite"
        >
          {error}
        </Text>
      ) : hint ? (
        <Text variant="small" color="textSecondary">
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.sm },
  field: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    gap: spacing.sm,
  },
  // minWidth 0: as in SearchBar, so the text box never spills out of a narrow field in the Arabic and Urdu fonts.
  // 16: an iPhone zooms the page in on smaller letters.
  input: { flex: 1, minWidth: 0, fontSize: 16, paddingVertical: spacing.md },
  ring: { position: 'absolute', top: -1, bottom: -1, start: -1, end: -1, borderWidth: 2, pointerEvents: 'none' },
});
