import { useTranslation } from 'react-i18next';
import { Image, Linking, StyleSheet, View } from 'react-native';

import { instagramUrl } from '@/features/settings/bookingProfile';
import { logoUrl } from '@/features/settings/logo';
import { phoneOk } from '@/lib/phone';
import { spacing, useTheme } from '@/theme';
import { Button, Card, Icon, Text } from '@/ui';

import type { BookingSalon } from './api';
import { mapsUrl } from './maps';
import { openDaysText, shownOpenDays } from './openDays';

export { mapsUrl };

/**
 * The salon on its public pages: the cover photo, logo, name, address and open days; directions, a call and its
 * Instagram (website brief 5.1).
 */
/** `call: false` when the page has the number and its buttons elsewhere (Your Booking). `named: false` when the page's band already has the logo, the name and the address (the booking page); the card then
 * names only the branch, when it differs. */
export function SalonCard({ salon, named = true, call = true }: { salon: BookingSalon & { open_days?: number[]; hours_set?: boolean }; named?: boolean; call?: boolean }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const days = openDaysText(shownOpenDays(salon), t as (key: string, values?: Record<string, unknown>) => string);
  return (
    <Card variant="outlined" style={styles.card} testID="booking-salon">
      {salon.cover_path ? (
        <Image
          source={{ uri: logoUrl(salon.cover_path) }}
          style={[styles.cover, { borderRadius: theme.radius.md }]}
          resizeMode="cover"
          accessibilityIgnoresInvertColors
          testID="booking-cover"
        />
      ) : null}
      {named || days || salon.branch_name !== salon.business_name ? (
        <View style={styles.row}>
          {!named ? null : salon.logo_path ? (
            <Image
              source={{ uri: logoUrl(salon.logo_path) }}
              style={styles.logo}
              resizeMode="contain"
              accessibilityIgnoresInvertColors
              testID="booking-logo"
            />
          ) : (
            <View style={[styles.mark, { backgroundColor: theme.colors.primary50, borderRadius: theme.radius.md }]}>
              <Icon name="scissors" size={22} color={theme.colors.primary500} />
            </View>
          )}
          <View style={styles.flex}>
            {named ? (
              <Text variant="h3" accessibilityRole="header">
                {salon.business_name}
              </Text>
            ) : null}
            {salon.branch_name !== salon.business_name ? (
              <Text variant={named ? 'body' : 'bodyStrong'} color={named ? 'textSecondary' : 'text'}>
                {salon.branch_name}
              </Text>
            ) : null}
            {named && salon.address ? (
              <Text variant="small" color="textSecondary" testID="booking-address">
                {salon.address}
              </Text>
            ) : null}
            {days ? (
              <Text variant="small" color="textSecondary" testID="booking-open-days">
                {days}
              </Text>
            ) : null}
          </View>
        </View>
      ) : null}
      <View style={styles.buttons}>
        <Button
          label={t('booking.directions')}
          icon="mapPin"
          variant="outline"
          size="md"
          onPress={() => void Linking.openURL(mapsUrl(salon))}
          testID="booking-directions"
        />
        {/* No Call button for a number that is not one, such as "000000000" saved before the check (F1). */}
        {call && salon.phone && phoneOk(salon.phone, salon.country_code) ? (
          <Button
            label={t('booking.call')}
            icon="phone"
            variant="outline"
            size="md"
            onPress={() => void Linking.openURL(`tel:${salon.phone!.replace(/[^\d+]/g, '')}`)}
            testID="booking-call"
          />
        ) : null}
        {salon.instagram ? (
          <Button
            label={t('booking.instagram')}
            icon="atSign"
            variant="outline"
            size="md"
            href={instagramUrl(salon.instagram)}
            external
            testID="booking-instagram-link"
          />
        ) : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  cover: { width: '100%', aspectRatio: 1200 / 630 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  logo: { width: 72, height: 48 },
  mark: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1, gap: 2 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
