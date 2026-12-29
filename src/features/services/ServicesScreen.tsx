import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { useCatalog, useSaveService, type Service } from '@/features/catalog/api';
import { recipeText } from '@/features/catalog/recipeText';
import { formatMoney } from '@/lib/money';
import { can } from '@/lib/permissions';
import { spacing } from '@/theme';
import {
  Button,
  EmptyState,
  FormError,
  HeaderBand,
  ListRow,
  QueryState,
  Screen,
  SectionHeader,
  SegmentTabs,
  StatusPill,
  Text,
  Thumb,
  useToast,
  type IconName,
} from '@/ui';

import { lowestPrice } from './petPrices';
import { StarterNote } from './StarterNote';

type Tab = 'active' | 'archived';

export function ServicesScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { business, role } = useWorkspace();
  const toast = useToast();
  const catalog = useCatalog(business.id);
  const save = useSaveService(business.id);
  const [tab, setTab] = useState<Tab>('active');
  const owner = can(role, 'manageServices');

  const open = (s: Service) =>
    owner ? () => router.push({ pathname: '/services/form', params: { id: s.id } }) : undefined;
  // Restore from the Archived tab (Release 3.1 F): saved as it is, active again (as the form's Restore Service does).
  const restore = (s: Service) =>
    save.mutate(
      {
        id: s.id,
        category_id: s.category_id,
        name: s.name,
        price_minor: s.price_minor,
        duration_min: s.duration_min,
        buffer_min: s.buffer_min,
        requires_room: s.requires_room,
        requires_patch_test: s.requires_patch_test,
        status: 'active',
      },
      { onSuccess: () => toast(t('services.restoredToast')) },
    );

  return (
    <Screen
      refreshing={catalog.isRefetching}
      onRefresh={() => void catalog.refetch()}
      header={
        <HeaderBand
          title={t('services.title')}
          onBack
          right={
            owner ? (
              <Button
                label={t('common.new')}
                icon="plus"
                size="sm"
                variant="secondary"
                onPress={() => router.push('/services/form')}
                testID="services-new"
              />
            ) : undefined
          }
        >
          <SegmentTabs<Tab>
            items={[
              { key: 'active', label: t('services.active') },
              { key: 'archived', label: t('services.archived') },
            ]}
            value={tab}
            onChange={setTab}
            testID="services-tab"
          />
        </HeaderBand>
      }
    >
      <QueryState
        query={catalog}
        isEmpty={(data) => !data.services.some((s) => s.status === tab)}
        empty={
          <EmptyState
            illustration="no-results"
            icon="scissors"
            message={t(tab === 'active' ? 'services.empty' : 'services.noArchived')}
            hint={tab === 'active' ? t('emptyHint.services') : undefined}
            actionLabel={owner && tab === 'active' ? t('services.add') : undefined}
            onAction={owner && tab === 'active' ? () => router.push('/services/form') : undefined}
          />
        }
      >
        {(data) => (
          <View style={styles.body}>
            {tab === 'active' ? <StarterNote /> : null}
            <FormError error={save.error} />
            {owner ? (
              <Button
                label={t('services.categories')}
                icon="grid"
                variant="ghost"
                size="md"
                onPress={() => router.push('/services/categories')}
                testID="services-categories"
              />
            ) : null}
            {data.categories.map((category, ci) => {
              const list = data.services.filter(
                (s) => s.category_id === category.id && s.status === tab,
              );
              if (!list.length) return null;
              return (
                <View key={category.id} style={styles.group}>
                  <SectionHeader title={category.name} />
                  {list.map((s) => {
                    const lowest = lowestPrice(s);
                    return (
                    <ListRow
                      key={s.id}
                      testID={`service-${s.name}`}
                      leading={<Thumb icon={category.icon as IconName} index={ci} size={44} />}
                      title={s.name}
                      meta={[
                        ...(s.duration_min !== null
                          ? [t('common.minutes', { n: s.duration_min })]
                          : []),
                        ...(s.recipe.length ? [recipeText(s.recipe, t)] : []),
                      ]}
                      badges={
                        s.requires_room || s.requires_patch_test || s.place !== 'salon' ? (
                          <>
                            {s.place !== 'salon' ? (
                              <StatusPill tone="primary" label={t(`homeVisits.places.${s.place}`)} />
                            ) : null}
                            {s.requires_room ? (
                              <StatusPill tone="info" label={t('services.needsRoom')} />
                            ) : null}
                            {s.requires_patch_test ? (
                              <StatusPill tone="warning" label={t('services.patchTest')} />
                            ) : null}
                          </>
                        ) : undefined
                      }
                      trailing={
                        <Text variant="bodyStrong" tabular>
                          {lowest.from ? t('services.from', { price: formatMoney(lowest.price) }) : formatMoney(lowest.price)}
                        </Text>
                      }
                      action={
                        owner && s.status === 'archived' ? (
                          <Button
                            label={t('services.restoreRow')}
                            variant="row"
                            size="sm"
                            loading={save.isPending && save.variables?.id === s.id}
                            disabled={save.isPending}
                            onPress={() => restore(s)}
                            testID={`service-restore-${s.name}`}
                          />
                        ) : undefined
                      }
                      chevron={owner}
                      onPress={open(s)}
                    />
                    );
                  })}
                </View>
              );
            })}
          </View>
        )}
      </QueryState>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.xl },
  group: { gap: spacing.sm },
});
