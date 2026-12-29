/** The top of a salon's booking page: its logo, name and address, and the visitor's language (redesign, step 7). */
import { useTranslation } from 'react-i18next';
import { Image, StyleSheet, View } from 'react-native';

import { LanguageButton } from '@/features/settings/LanguageSheet';
import { logoUrl } from '@/features/settings/logo';
import { spacing, useTheme } from '@/theme';
import { Avatar, HeaderBand, Text, useWide } from '@/ui';

import type { BookingSalon } from './api';

export function SalonBand({ salon }: { salon: BookingSalon }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const wide = useWide();
  // A computer has a plain page header instead of the coloured one.
  const band = theme.variants.header === 'band' && !wide;
  return (
    <HeaderBand
      top={
        <View style={styles.row}>
          {salon.logo_path ? (
            <View style={[styles.logo, { borderRadius: theme.radius.md, borderColor: theme.colors.border, backgroundColor: theme.colors.surface }]}>
              <Image source={{ uri: logoUrl(salon.logo_path) }} style={styles.picture} resizeMode="contain" accessibilityIgnoresInvertColors testID="booking-logo" />
            </View>
          ) : (
            <Avatar name={salon.business_name} size={56} tone={band ? { fill: theme.colors.surface, ink: theme.colors.primaryText } : undefined} />
          )}
          <View style={styles.words}>
            <Text variant="h3" accessibilityRole="header" color={band ? 'onHeader' : 'text'}>
              {salon.business_name}
            </Text>
            <Text variant="small" color={band ? 'onHeaderMuted' : 'textSecondary'} testID={salon.address ? 'booking-address' : undefined}>
              {salon.address || t('booking.title')}
            </Text>
          </View>
          <LanguageButton onBand={band} />
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.md },
  logo: { width: 56, height: 56, overflow: 'hidden', borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  picture: { width: 48, height: 48 },
  words: { flex: 1, minWidth: 140, gap: 2 },
});
