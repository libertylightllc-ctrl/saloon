import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { Service } from '@/features/catalog/api';
import { recipeText } from '@/features/catalog/recipeText';
import { formatMoney } from '@/lib/money';
import { spacing, useTheme } from '@/theme';
import { Card, Icon, StatusPill, Stepper, Text, Thumb, type IconName } from '@/ui';

/** A service in Quick sale: duration, what it uses from stock, price and a stepper. */
export function ServiceTile({
  service,
  icon,
  index,
  qty,
  onChange,
  width,
  prepaid = null,
}: {
  service: Service;
  icon: IconName;
  index: number;
  qty: number;
  onChange: (n: number) => void;
  /** Wider screens: the tile's exact width, so every row lines up; phones: two per row. */
  width?: number;
  /** The customer chosen has this prepaid: "Prepaid · 10 left". */
  prepaid?: string | null;
}) {
  const theme = useTheme();
  const { t } = useTranslation();
  const recipe = recipeText(service.recipe, t);
  return (
    <Card
      variant="outlined"
      padding={spacing.md}
      style={[styles.tile, width ? { flexBasis: width, flexGrow: 0, width } : null, qty > 0 && { borderColor: theme.colors.primary400 }]}
    >
      <View style={styles.tileTop}>
        <Thumb icon={icon} index={index} size={44} />
        <View style={styles.flex}>
          {/* Name and recipe wrap in full, never "…" (Batch 2, item 10): a row of tiles grows to its longest. */}
          <Text variant="bodyStrong" weight="semibold">
            {service.name}
          </Text>
          {service.duration_min !== null ? (
            <View style={styles.duration}>
              <Icon name="clock" size={12} color={theme.colors.textSecondary} />
              <Text variant="small" color="textSecondary">
                {t('common.minutes', { n: service.duration_min })}
              </Text>
            </View>
          ) : null}
        </View>
      </View>
      {prepaid ? (
        <View style={styles.prepaid} testID={`tile-prepaid-${service.name}`}>
          <StatusPill tone="success" label={prepaid} wrap />
        </View>
      ) : null}
      {recipe ? (
        <Text variant="small" color="textSecondary">
          {recipe}
        </Text>
      ) : null}
      {/* Price and stepper sit at the tile's foot, so a row of tiles lines up when one name takes two lines. */}
      <View style={styles.foot}>
        <Text variant="h4" weight="bold" tabular numberOfLines={1}>
          {formatMoney(service.price_minor)}
        </Text>
        <Stepper value={qty} onChange={onChange} itemLabel={service.name} fullWidth testID={`tile-${service.name}`} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  tile: { flexBasis: '46%', flexGrow: 1, gap: spacing.sm },
  foot: { marginTop: 'auto', gap: spacing.sm },
  tileTop: { flexDirection: 'row', gap: spacing.sm },
  prepaid: { flexDirection: 'row' },
  duration: { flexDirection: 'row', alignItems: 'center', gap: 4 },
});
