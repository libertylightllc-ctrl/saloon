/**
 * The "?" in every signed-in screen's header (Help A to Z): opens the help for the screen it is on. Drawn like the
 * back button, so it reads on the navy band and on a plain header alike.
 */
import { usePathname, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet } from 'react-native';

import { tapTarget, useTheme } from '@/theme';
import { Button, Icon, useOnBand } from '@/ui';

export function HelpButton() {
  const { t } = useTranslation();
  const theme = useTheme();
  const router = useRouter();
  const path = usePathname();
  const onBand = useOnBand();
  if (path.startsWith('/help')) return null;
  const size = 40;
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/help', params: { from: path } })}
      accessibilityRole="button"
      accessibilityLabel={t('help.open')}
      hitSlop={(tapTarget - size) / 2 + 2}
      style={({ pressed }) => [
        styles.base,
        { width: size, height: size },
        pressed && styles.pressed,
      ]}
      testID="header-help"
    >
      <Icon
        name="circleHelp"
        size={22}
        strokeWidth={2}
        color={onBand ? theme.colors.onHeader : theme.colors.text}
      />
    </Pressable>
  );
}

/** The same help from an empty page: "How It Works". */
export function HowItWorks() {
  const { t } = useTranslation();
  const router = useRouter();
  const path = usePathname();
  return <Button label={t('help.howItWorks')} variant="ghost" size="md" onPress={() => router.push({ pathname: '/help', params: { from: path } })} testID="empty-help" />;
}

const styles = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center', borderRadius: 20 },
  pressed: { opacity: 0.6 },
});
