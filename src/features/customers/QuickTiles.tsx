/** Book, Sale, WhatsApp and Call under a customer's name (redesign, step 3): each only for who may, and with a phone. */
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Linking, Platform, Pressable, StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { waNumber } from '@/features/sales/whatsappText';
import { dialCodeOf } from '@/lib/countries';
import { can } from '@/lib/permissions';
import { phoneOk } from '@/lib/phone';
import { spacing, useTheme } from '@/theme';
import { Icon, Text, type IconName } from '@/ui';

export function QuickTiles({
  customer,
  mayBook,
}: {
  /** `phone`: null when there is none, or when this login does not see phone numbers. */
  customer: { id: string; name: string; phone: string | null };
  mayBook: boolean;
}) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const router = useRouter();
  const { business, role, rules } = useWorkspace();
  const phone = customer.phone && phoneOk(customer.phone, business.country_code) ? customer.phone : null;
  const wa = phone ? waNumber(phone, dialCodeOf(business.country_code)) : '';
  const who = { customer: customer.id, customerName: customer.name };
  const tiles: { key: string; label: string; icon: IconName; onPress?: () => void; href?: string }[] = [];
  if (mayBook)
    tiles.push({
      key: 'book',
      label: t('customers.book'),
      icon: 'calendarPlus',
      onPress: () => router.push({ pathname: '/appointment/new', params: { kind: 'booking', ...who } }),
    });
  if (can(role, 'sell', rules))
    tiles.push({
      key: 'sale',
      label: t('tabs.sale'),
      icon: 'receipt',
      onPress: () => router.push({ pathname: '/sale', params: who }),
    });
  if (wa)
    tiles.push({
      key: 'whatsapp',
      label: t('branch.receiptModes.whatsapp'),
      icon: 'messageCircle',
      onPress: () => void Linking.openURL(`https://wa.me/${wa}`),
    });
  if (phone)
    tiles.push({
      key: 'call',
      label: t('booking.call'),
      icon: 'phone',
      // A link, as on Home Visits: the phone asks before it calls.
      href: `tel:${phone.replace(/[^\d+]/g, '')}`,
    });
  if (!tiles.length) return null;
  return (
    <View style={styles.row} testID="customer-tiles">
      {tiles.map((x, i) => (
        <Pressable
          key={x.key}
          onPress={x.onPress ?? (Platform.OS === 'web' ? undefined : () => void Linking.openURL(x.href!))}
          {...(x.href && Platform.OS === 'web' ? ({ href: x.href } as object) : null)}
          accessibilityRole={x.href ? 'link' : 'button'}
          accessibilityLabel={x.label}
          testID={`customer-${x.key}`}
          style={({ pressed }) => [
            styles.tile,
            {
              borderRadius: radius.card,
              backgroundColor: i === 0 ? colors.primaryAction : colors.surface,
            },
            pressed && styles.pressed,
          ]}
        >
          <Icon name={x.icon} size={20} color={i === 0 ? colors.onPrimary : colors.primaryText} />
          <Text variant="small" weight="semibold" align="center" color={i === 0 ? 'onPrimary' : 'primaryText'}>
            {x.label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.sm },
  tile: {
    flex: 1,
    minWidth: 0,
    minHeight: 72,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 2,
    paddingVertical: spacing.sm,
  },
  pressed: { opacity: 0.8 },
});
