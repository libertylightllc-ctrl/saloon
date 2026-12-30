import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { Service } from '@/features/catalog/api';
import { recipeText } from '@/features/catalog/recipeText';
import { StatusPill, Text } from '@/ui';

import { SaleTile } from './SaleTile';

/** A service on the sale page: name, how long it takes, what it uses from stock, and its price. */
export function ServiceTile({
  service,
  qty,
  onChange,
  width,
  prepaid = null,
}: {
  service: Service;
  qty: number;
  onChange: (n: number) => void;
  width?: number;
  /** The customer chosen has this prepaid: "Prepaid · 10 left". */
  prepaid?: string | null;
}) {
  const { t } = useTranslation();
  const recipe = recipeText(service.recipe, t);
  return (
    <SaleTile name={service.name} price={service.price_minor} qty={qty} onChange={onChange} width={width} testID={`tile-${service.name}`}>
      {service.duration_min !== null ? (
        <Text variant="small" color="textSecondary">
          {t('common.minutes', { n: service.duration_min })}
        </Text>
      ) : null}
      {recipe ? (
        <Text variant="small" color="textSecondary">
          {recipe}
        </Text>
      ) : null}
      {prepaid ? (
        <View style={styles.prepaid} testID={`tile-prepaid-${service.name}`}>
          <StatusPill tone="success" label={prepaid} wrap />
        </View>
      ) : null}
    </SaleTile>
  );
}

const styles = StyleSheet.create({ prepaid: { flexDirection: 'row', paddingTop: 4 } });
