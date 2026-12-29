import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, TextInput, View } from 'react-native';

import { spacing, useTheme } from '@/theme';

import { Icon } from './Icon';
import { IconButton } from './IconButton';
import { NO_OUTLINE } from './noOutline';
import { START_ALIGN, useFontFamily } from './Text';

export interface SearchBarProps {
  value?: string;
  onChangeText?: (text: string) => void;
  placeholder?: string;
  /** Shows the round (gents) / square (ladies) filter button at the end. */
  onFilter?: () => void;
  onSubmit?: () => void;
  /** Render as a button that opens the search screen. */
  onPress?: () => void;
  testID?: string;
}

export function SearchBar({
  value,
  onChangeText,
  placeholder,
  onFilter,
  onSubmit,
  onPress,
  testID,
}: SearchBarProps) {
  const theme = useTheme();
  const font = useFontFamily();
  const { t } = useTranslation();
  const [focused, setFocused] = useState(false);

  return (
    <View
      style={[
        styles.bar,
        { backgroundColor: theme.colors.surface, borderRadius: theme.radius.field, borderColor: theme.colors.fieldLine },
      ]}
    >
      <Icon name="search" size={20} color={theme.colors.textSecondary} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        onSubmitEditing={onSubmit}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onPressIn={onPress}
        testID={testID}
        editable={!onPress}
        placeholder={placeholder ?? t('common.search')}
        placeholderTextColor={theme.colors.textSecondary}
        accessibilityLabel={placeholder ?? t('common.search')}
        returnKeyType="search"
        selectionColor={theme.colors.primary500}
        style={[
          styles.input,
          NO_OUTLINE,
          { fontFamily: font('regular'), color: theme.colors.text, textAlign: START_ALIGN },
        ]}
      />
      {onFilter ? (
        <IconButton
          icon="sliders"
          variant="filled"
          size={36}
          onPress={onFilter}
          accessibilityLabel={t('common.filter')}
        />
      ) : null}
      {/* Inside the bar, so it also shows on a header in the same colour. */}
      {focused ? <View style={[styles.ring, { borderColor: theme.colors.primary500, borderRadius: theme.radius.field - 1 }]} testID={testID ? `${testID}-ring` : undefined} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    height: 52,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingStart: spacing.lg,
    paddingEnd: spacing.sm,
    gap: spacing.sm,
  },
  // minWidth 0: on the web a text box is at least about 20 letters wide, wider than a 320 px bar in the Arabic and
  // Urdu fonts, so it spilled out of the bar and tapping it pushed the header sideways.
  input: { flex: 1, minWidth: 0, fontSize: 16, paddingVertical: spacing.sm },
  ring: { position: 'absolute', top: 0, bottom: 0, start: 0, end: 0, borderWidth: 2, pointerEvents: 'none' },
});
