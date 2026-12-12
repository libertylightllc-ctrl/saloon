/**
 * Settings → Tax & receipts → Services and products (brief B2, B7): what each one is for tax — hair service, other
 * service, product or exempt — and in India its SAC (services), HSN and GST rate (products). Saved together.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { useCatalog } from '@/features/catalog/api';
import { asJson, supabase } from '@/lib/supabase';
import { spacing } from '@/theme';
import { Button, Card, Chip, FormError, HeaderBand, QueryState, Screen, SectionHeader, Text, TextField, useToast } from '@/ui';

const CATEGORIES = ['hair_service', 'other_service', 'product', 'exempt'] as const;
const GST = [0, 5, 18, 40] as const;

interface Change {
  type: 'service' | 'item';
  id: string;
  tax_category?: string;
  sac_code?: string;
  hsn_code?: string;
  gst_rate?: number;
}

function useProducts(businessId: string) {
  return useQuery({
    queryKey: ['tax-items', businessId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('inventory_items')
        .select('id, name, kind, tax_category, gst_rate, hsn_code')
        .eq('business_id', businessId)
        .eq('kind', 'retail')
        .order('name');
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function TaxItemsScreen() {
  const { t } = useTranslation();
  const toast = useToast();
  const client = useQueryClient();
  const { business } = useWorkspace();
  const india = business.country_code === 'IN';
  const catalog = useCatalog(business.id);
  const products = useProducts(business.id);
  const [changes, setChanges] = useState<Record<string, Change>>({});
  const change = (c: Change) => setChanges((all) => ({ ...all, [`${c.type}:${c.id}`]: { ...all[`${c.type}:${c.id}`], ...c } }));
  const save = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc('set_item_tax', { p_business: business.id, p: asJson({ items: Object.values(changes) }) });
      if (error) throw error;
    },
    onSuccess: () => {
      setChanges({});
      toast(t('taxSettings.saved'));
      void client.invalidateQueries({ queryKey: ['tax-items', business.id] });
      void client.invalidateQueries({ queryKey: ['item-tax', business.id] });
      void catalog.refetch();
    },
  });

  const pick = (type: Change['type'], id: string, current: string) => {
    const value = changes[`${type}:${id}`]?.tax_category ?? current;
    return (
      <View style={styles.chips}>
        {CATEGORIES.map((c) => (
          <Chip key={c} label={t(`taxSettings.categories.${c}`)} selected={value === c} onPress={() => change({ type, id, tax_category: c })} testID={`tax-cat-${id}-${c}`} />
        ))}
      </View>
    );
  };

  return (
    <Screen
      header={<HeaderBand title={t('taxSettings.items')} onBack />}
      footer={<Button label={t('common.save')} disabled={!Object.keys(changes).length} loading={save.isPending} onPress={() => save.mutate()} testID="tax-items-save" />}
    >
      <View style={styles.body}>
        <Text variant="small" color="textSecondary">
          {t('taxSettings.itemsHint')}
        </Text>
        <FormError error={save.error} />
        <SectionHeader title={t('taxSettings.services')} />
        <QueryState query={catalog}>
          {(c) => (
            <View style={styles.list}>
              {c.services.filter((s) => s.status === 'active').map((s) => (
                <Card key={s.id} variant="outlined" style={styles.card}>
                  <Text variant="bodyStrong">{s.name}</Text>
                  {pick('service', s.id, s.tax_category)}
                  {india ? (
                    <TextField
                      label={t('taxSettings.sac')}
                      value={changes[`service:${s.id}`]?.sac_code ?? s.sac_code ?? ''}
                      onChangeText={(x) => change({ type: 'service', id: s.id, sac_code: x.replace(/\D/g, '') })}
                      keyboardType="number-pad"
                      maxLength={6}
                    />
                  ) : null}
                </Card>
              ))}
            </View>
          )}
        </QueryState>
        <SectionHeader title={t('taxSettings.products')} />
        <QueryState query={products}>
          {(items) => (
            <View style={styles.list}>
              {items.map((i) => (
                <Card key={i.id} variant="outlined" style={styles.card}>
                  <Text variant="bodyStrong">{i.name}</Text>
                  {pick('item', i.id, i.tax_category)}
                  {india ? (
                    <>
                      <View style={styles.chips}>
                        {GST.map((g) => (
                          <Chip
                            key={g}
                            label={`GST ${g}%`}
                            selected={(changes[`item:${i.id}`]?.gst_rate ?? i.gst_rate) === g}
                            onPress={() => change({ type: 'item', id: i.id, gst_rate: g })}
                          />
                        ))}
                      </View>
                      <TextField
                        label={t('taxSettings.hsn')}
                        value={changes[`item:${i.id}`]?.hsn_code ?? i.hsn_code ?? ''}
                        onChangeText={(x) => change({ type: 'item', id: i.id, hsn_code: x.replace(/\D/g, '') })}
                        keyboardType="number-pad"
                        maxLength={8}
                      />
                    </>
                  ) : null}
                </Card>
              ))}
            </View>
          )}
        </QueryState>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.lg },
  list: { gap: spacing.md },
  card: { gap: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
